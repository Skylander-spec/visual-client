//! Visual Client Friend Hub. Private stdio is the only control plane.
//! Peers cannot choose a TCP destination or request a game launch.
mod beacon;
use iroh::{
    Endpoint, EndpointAddr, EndpointId, RelayMode, SecretKey,
    endpoint::{Connection, IncomingAddr, RecvStream, SendStream, presets},
};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    collections::HashMap,
    io::{BufRead, Write},
    net::{Ipv4Addr, SocketAddr, SocketAddrV4},
    sync::Arc,
    time::{Duration, Instant},
};
use tokio::{
    io::AsyncWriteExt,
    net::{TcpListener, TcpStream},
    sync::{Semaphore, mpsc},
    task::JoinSet,
    time::timeout,
};

const ALPN: &[u8] = b"visual-client/friends/1";
const TIMEOUT: Duration = Duration::from_secs(12);
const MAX_FRAME: usize = 4096;
const MAX_CONNECTIONS: usize = 48;
type Result<T> = std::result::Result<T, Box<dyn std::error::Error + Send + Sync>>;
type Stream = (SendStream, RecvStream);

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase")]
enum Command {
    Init {
        key: String,
        online: bool,
    },
    Discover {
        ids: Vec<String>,
    },
    Connect {
        id: String,
        addresses: Vec<SocketAddrV4>,
        relay: Option<u8>,
    },
    Send {
        link: u32,
        payload: Value,
    },
    Share {
        link: u32,
        port: u16,
        name: String,
    },
    Listen {
        link: u32,
    },
    Revoke {
        link: u32,
    },
    Drop {
        link: u32,
    },
    Shutdown,
}
enum Action {
    Send(Value),
    Share(u16, String),
    Listen,
    Revoke,
}
enum Event {
    Open(u32, mpsc::Sender<Action>, String, bool),
    Closed(u32),
}

fn emit(v: Value) {
    // No errors, payloads, invite tickets or key material go to diagnostic logs.
    if writeln!(std::io::stdout().lock(), "{v}").is_err() {
        std::process::exit(0);
    }
}
fn local(ip: &Ipv4Addr) -> bool {
    ip.is_private() || *ip == Ipv4Addr::LOCALHOST
}
fn addresses(endpoint: &Endpoint) -> Vec<SocketAddrV4> {
    let addr = endpoint.addr();
    let mut list: Vec<_> = addr
        .ip_addrs()
        .filter_map(|s| match s {
            SocketAddr::V4(v4) if v4.ip().is_private() => Some(*v4),
            _ => None,
        })
        .take(5)
        .collect();
    if let Some(s) = endpoint.bound_sockets().iter().find(|s| s.is_ipv4()) {
        list.push(SocketAddrV4::new(Ipv4Addr::LOCALHOST, s.port()));
    }
    list
}
async fn bind(key: &SecretKey, online: bool, port: u16) -> Result<Endpoint> {
    let builder = if online {
        // Use the relay set without publishing a persistent lookup record.
        Endpoint::builder(presets::Minimal).relay_mode(RelayMode::Default)
    } else {
        Endpoint::builder(presets::Minimal)
            .relay_mode(RelayMode::Disabled)
            .clear_ip_transports()
    };
    Ok(builder
        .secret_key(key.clone())
        .alpns(vec![ALPN.to_vec()])
        .bind_addr((Ipv4Addr::UNSPECIFIED, port))?
        .bind()
        .await?)
}

// Codes carry only an index. No URL supplied by another user is opened.
fn relays() -> [iroh::RelayUrl; 4] {
    use iroh::defaults::prod::*;
    [
        default_eu_relay().url,
        default_na_east_relay().url,
        default_na_west_relay().url,
        default_ap_relay().url,
    ]
}
fn relay_hint(ep: &Endpoint) -> Option<u8> {
    let addr = ep.addr();
    let relay = addr.relay_urls().next()?;
    relays().iter().position(|v| v == relay).map(|p| p as u8)
}
async fn connect(
    endpoint: Endpoint,
    online: bool,
    id: &str,
    addresses: Vec<SocketAddrV4>,
    relay: Option<u8>,
) -> Result<Connection> {
    let peer = id.parse::<EndpointId>()?;
    if peer == endpoint.id() || addresses.len() > 6 {
        return Err("peer".into());
    }
    let mut addr = EndpointAddr::new(peer);
    if online {
        let index = relay.or_else(|| relay_hint(&endpoint)).ok_or("relay")?;
        addr = addr.with_relay_url(relays().get(index as usize).ok_or("relay")?.clone());
        if !addresses.is_empty() {
            return Err("unexpected IP".into());
        }
    }
    for a in addresses {
        if !local(a.ip()) || a.port() < 1024 {
            return Err("address".into());
        }
        addr = addr.with_ip_addr(SocketAddr::V4(a));
    }
    if !online && addr.ip_addrs().next().is_none() {
        return Err("lan".into());
    }
    Ok(timeout(TIMEOUT, endpoint.connect(addr, ALPN)).await??)
}

// Both peers use a separate, bounded control stream. The reader always finishes a
// full message before a select! can cancel the consumer.
async fn read_messages(mut recv: RecvStream, tx: mpsc::Sender<Value>) -> Result<()> {
    let mut count = 0;
    let mut start = Instant::now();
    loop {
        let mut size = [0; 2];
        recv.read_exact(&mut size).await?;
        let n = usize::from(u16::from_be_bytes(size));
        if n == 0 || n > MAX_FRAME {
            return Err("size".into());
        }
        if start.elapsed() >= Duration::from_secs(10) {
            count = 0;
            start = Instant::now();
        }
        count += 1;
        if count > 40 {
            return Err("rate".into());
        }
        let mut buf = vec![0; n];
        timeout(TIMEOUT, recv.read_exact(&mut buf)).await??;
        let msg = serde_json::from_slice::<Value>(&buf)?;
        if !msg.is_object() || tx.send(msg).await.is_err() {
            return Ok(());
        }
    }
}

async fn control(conn: &Connection, incoming: bool) -> Result<Stream> {
    if incoming {
        let (send, mut recv) = conn.accept_bi().await?;
        let mut header = [0; 3];
        recv.read_exact(&mut header).await?;
        if &header != b"VC1" {
            return Err("protocol".into());
        }
        Ok((send, recv))
    } else {
        let (mut send, recv) = conn.open_bi().await?;
        send.write_all(b"VC1").await?;
        Ok((send, recv))
    }
}

// Validate only the two public, pre-login packets. Never rewrite a login,
// respond for the game, handle credentials or change the server's auth mode.
async fn packet(recv: &mut RecvStream, buf: &mut Vec<u8>) -> Result<usize> {
    let mut size = 0;
    for shift in [0, 7] {
        let mut b = [0];
        recv.read_exact(&mut b).await?;
        buf.push(b[0]);
        size |= ((b[0] & 127) as usize) << shift;
        if b[0] < 128 {
            if size == 0 || size > 512 {
                return Err("packet".into());
            }
            let start = buf.len();
            buf.resize(start + size, 0);
            recv.read_exact(&mut buf[start..]).await?;
            return Ok(start);
        }
    }
    Err("packet".into())
}

fn intent(body: &[u8]) -> Option<u8> {
    let (&0, mut rest) = body.split_first()? else {
        return None;
    };
    // Protocol number as VarInt.
    let prefix = rest.iter().take(5).position(|b| *b < 128)?;
    rest = &rest[prefix + 1..];
    let (&len, rest) = rest.split_first()?;
    let host = rest.get(..len as usize)?;
    if ![&b"127.0.0.1"[..], b"localhost", b"::1", b"[::1]"].contains(&host) {
        return None;
    }
    match rest.get(len as usize..)? {
        [_, _, i @ (1 | 2)] => Some(*i),
        _ => None,
    }
}

fn login_matches(body: &[u8], name: &str) -> bool {
    let n = name.len();
    (1..=16).contains(&n)
        && body.len() == n + 2 + 16
        && body[0] == 0
        && body[1] as usize == n
        && body[2..n + 2] == *name.as_bytes()
}
async fn preface(recv: &mut RecvStream, name: &str) -> Result<Vec<u8>> {
    let mut buf = Vec::new();
    let first = packet(recv, &mut buf).await?;
    match intent(&buf[first..]) {
        Some(1) => (),
        Some(2) => {
            let second = packet(recv, &mut buf).await?;
            if !login_matches(&buf[second..], name) {
                return Err("name".into());
            }
        }
        _ => return Err("handshake".into()),
    }
    Ok(buf)
}

async fn pump(socket: TcpStream, (mut send, mut recv): Stream) -> Result<()> {
    socket.set_nodelay(true)?;
    let (mut reader, mut writer) = socket.into_split();
    tokio::select! {
        r = tokio::io::copy(&mut recv, &mut writer) => {r?;writer.shutdown().await?;},
        r = tokio::io::copy(&mut reader, &mut send) => {r?;send.finish()?;},
    }
    Ok(())
}
async fn host(link: u32, mut stream: Stream, port: u16, name: String) -> Result<()> {
    let buf = timeout(TIMEOUT, preface(&mut stream.1, &name)).await??;
    let mut socket = timeout(
        Duration::from_secs(3),
        TcpStream::connect((Ipv4Addr::LOCALHOST, port)),
    )
    .await??;
    socket.write_all(&buf).await?;
    emit(json!({"event":"playing","link":link}));
    pump(socket, stream).await
}

async fn listen(listener: &Option<TcpListener>) -> std::io::Result<TcpStream> {
    match listener {
        Some(l) => Ok(l.accept().await?.0),
        None => std::future::pending().await,
    }
}

async fn run_link(
    link: u32,
    conn: &Connection,
    incoming: bool,
    events: &mpsc::Sender<Event>,
) -> Result<()> {
    let (mut send, recv) = timeout(TIMEOUT, control(conn, incoming)).await??;
    let (tx, mut actions) = mpsc::channel(24);
    let (reader, mut incoming_msg) = mpsc::channel(12);
    let mut tasks = JoinSet::new();
    tasks.spawn(read_messages(recv, reader));
    let mut transfers = JoinSet::new();
    let mut target: Option<(u16, String)> = None;
    let mut listener = None;
    events
        .send(Event::Open(
            link,
            tx,
            conn.remote_id().to_string(),
            incoming,
        ))
        .await?;
    loop {
        tokio::select! {
            biased;
            _ = conn.closed() => break,
            action = actions.recv() => match action {
                None => break,
                Some(Action::Send(v)) => {
                    let bytes = serde_json::to_vec(&v)?;
                    if bytes.len() > MAX_FRAME {break;}
                    timeout(Duration::from_secs(4), async {
                        send.write_all(&(bytes.len() as u16).to_be_bytes()).await?;
                        send.write_all(&bytes).await
                    }).await??;
                },
                Some(Action::Revoke) => {
                    target = None;
                    listener = None;
                    transfers.shutdown().await;
                },
                Some(Action::Share(port,name)) => {
                    if port < 1024 || name.is_empty() || name.len() > 16 || !name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_') {break;}
                    transfers.shutdown().await;
                    listener = None;
                    target = Some((port,name));
                },
                Some(Action::Listen) => {
                    target = None;
                    transfers.shutdown().await;
                    let local = TcpListener::bind((Ipv4Addr::LOCALHOST,0)).await?;
                    emit(json!({"event":"listening","link":link,"port":local.local_addr()?.port()}));
                    listener = Some(local);
                }
            },
            msg = incoming_msg.recv() => {
                let Some(payload) = msg else {break;};
                emit(json!({"event":"message","link":link,"payload":payload}));
            },
            _ = transfers.join_next(), if !transfers.is_empty() => {
                if transfers.is_empty() { emit(json!({"event":"idle","link":link})); }
            },
            next = conn.accept_bi() => {
                let stream = next?;
                let Some((port,name)) = &target else { break; };
                if transfers.len() < 3 {
                    transfers.spawn(host(link,stream,*port,name.clone()));
                }
            },
            socket = listen(&listener), if transfers.len() < 3 => {
                let socket = socket?;
                let connection = conn.clone();
                transfers.spawn(async move {
                    let stream = timeout(TIMEOUT,connection.open_bi()).await??;
                    pump(socket,stream).await
                });
            },
        }
    }
    Ok(())
}
async fn session(link: u32, conn: Connection, incoming: bool, events: mpsc::Sender<Event>) {
    let _ = run_link(link, &conn, incoming, &events).await;
    conn.close(0u32.into(), b"bye");
    let _ = events.send(Event::Closed(link)).await;
}

async fn run() -> Result<()> {
    let (writer, mut cmds) = mpsc::channel(64);
    // A pipe EOF (including launcher crash) must tear down every share.
    std::thread::spawn(move || {
        for line in std::io::stdin().lock().lines() {
            let Ok(line) = line else {
                break;
            };
            if line.len() > 16384 {
                break;
            }
            let Ok(cmd) = serde_json::from_str::<Command>(&line) else {
                break;
            };
            if writer.blocking_send(cmd).is_err() {
                break;
            }
        }
    });
    let Some(Command::Init { key, online }) = cmds.recv().await else {
        return Err("init".into());
    };
    let secret = key.parse::<SecretKey>().map_err(|_| "key")?;
    drop(key);
    // A stable port makes automatic LAN reconnect possible, with a safe fallback
    // when another program already owns it.
    let id = secret.public();
    let port = 30000 + (u16::from_be_bytes([id.as_bytes()[0], id.as_bytes()[1]]) % 16000);
    let endpoint = match bind(&secret, online, port).await {
        Ok(ep) => ep,
        Err(_) => bind(&secret, online, 0).await?,
    };
    drop(secret);
    let mut addrs = addresses(&endpoint);
    emit(json!({"event":"ready","id":endpoint.id().to_string(),"addresses":addrs}));
    let mut check = tokio::time::interval(Duration::from_secs(3));
    let mut relay = None;
    let permits = Arc::new(Semaphore::new(MAX_CONNECTIONS));
    let (events, mut rx) = mpsc::channel(128);
    let mut next = 0u32;
    let mut links = HashMap::new();
    let mut discovery = JoinSet::new();
    loop {
        tokio::select! {
            _ = check.tick() => {
                let current = addresses(&endpoint);
                if addrs != current {
                    emit(json!({"event":"addresses","addresses":current}));
                    addrs = current;
                }
                let connected = if online {relay_hint(&endpoint)} else {None};
                if connected != relay {
                    relay = connected;
                    emit(json!({"event":"relay","connected":connected.is_some(),"index":connected}));
                }
            },
            Some(event) = rx.recv() => match event {
                Event::Open(link,tx,id,incoming) => {
                    links.insert(link,tx);
                    emit(json!({"event":"open","id":id,"link":link,"inbound":incoming}));
                },
                Event::Closed(link) => {
                    if links.remove(&link).is_some() {emit(json!({"event":"closed","link":link}));}
                }
            },
            incoming = endpoint.accept() => {
                let Some(incoming) = incoming else {break;};
                if !online && !matches!(incoming.remote_addr(),IncomingAddr::Ip(SocketAddr::V4(a)) if local(a.ip())) {
                    incoming.refuse();
                    continue;
                }
                let Ok(permit) = permits.clone().try_acquire_owned() else {
                    incoming.refuse();
                    continue;
                };
                next = next.wrapping_add(1);
                let tx = events.clone();
                tokio::spawn(async move {
                    let _permit = permit;
                    if let Ok(Ok(conn)) = timeout(TIMEOUT,async { incoming.await }).await {
                        session(next,conn,true,tx).await;
                    }
                });
            },
            cmd = cmds.recv() => {
                let (link,action) = match cmd {
                    Some(Command::Discover{ids})=>{
                        discovery.shutdown().await;
                        if !online && !ids.is_empty() && ids.len()<=32 && ids.iter().all(|s|s.parse::<EndpointId>().is_ok()) {
                            discovery.spawn(beacon::run(id.to_string(),ids,addrs.clone()));
                        }
                        continue;
                    },
                    Some(Command::Connect{id,addresses,relay}) => {
                        let Ok(permit) = permits.clone().try_acquire_owned() else {
                            emit(json!({"event":"failed","id":id}));
                            continue;
                        };
                        next = next.wrapping_add(1);
                        let ep = endpoint.clone();
                        let tx = events.clone();
                        tokio::spawn(async move {
                            let _permit = permit;
                            match connect(ep,online,&id,addresses,relay).await {
                                Ok(conn) => session(next,conn,false,tx).await,
                                Err(_) => emit(json!({"event":"failed","id":id})),
                            }
                        });
                        continue;
                    },
                    Some(Command::Send{link,payload}) => (link,Action::Send(payload)),
                    Some(Command::Share{link,port,name}) => (link,Action::Share(port,name)),
                    Some(Command::Listen{link}) => (link,Action::Listen),
                    Some(Command::Revoke{link}) => (link,Action::Revoke),
                    Some(Command::Drop{link}) => {
                        links.remove(&link);
                        emit(json!({"event":"closed","link":link}));
                        continue;
                    },
                    _ => break,
                };
                if let Some(tx) = links.get(&link) && tx.try_send(action).is_err() {
                    links.remove(&link);
                    emit(json!({"event":"closed","link":link}));
                }
            }
        }
    }
    discovery.shutdown().await;
    drop(links);
    let _ = timeout(Duration::from_secs(2), endpoint.close()).await;
    Ok(())
}

#[tokio::main(worker_threads = 2)]
async fn main() {
    if run().await.is_err() {
        emit(json!({"event":"error"}));
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restrict_local() {
        assert!(local(&Ipv4Addr::LOCALHOST));
        assert!(local(&Ipv4Addr::new(192, 168, 100, 2)));
        assert!(!local(&Ipv4Addr::new(203, 0, 113, 1)));
        assert!(!local(&Ipv4Addr::UNSPECIFIED));
    }
    #[test]
    fn game_preface() {
        let mut data = b"\x00\xff\x06\x09127.0.0.1\x63\xdd\x02".to_vec();
        assert_eq!(intent(&data), Some(2));
        for n in 0..data.len() {
            assert_eq!(intent(&data[..n]), None);
        }
        data[4] = b'9';
        assert_eq!(intent(&data), None);
        let mut login = b"\x00\x03Sky".to_vec();
        login.extend_from_slice(&[0; 16]);
        assert!(login_matches(&login, "Sky"));
        assert!(!login_matches(&login, "Eve"));
        login.push(0);
        assert!(!login_matches(&login, "Sky"));
    }
}
