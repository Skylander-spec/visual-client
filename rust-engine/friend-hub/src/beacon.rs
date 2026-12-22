//! Optional local discovery after an address change. Only the native helper
//! listens on the network. The Electron launcher never binds a discovery port.
//! A rotating hint is not an identity proof. Only iroh authenticates a peer.
use crate::{emit, local};
use serde_json::json;
use sha2::{Digest, Sha256};
use socket2::{Domain, Protocol, SockRef, Socket, Type};
use std::{
    collections::HashMap,
    io,
    net::{Ipv4Addr, SocketAddr, SocketAddrV4},
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use tokio::net::UdpSocket;

const GROUP: Ipv4Addr = Ipv4Addr::new(239, 255, 84, 67);
const PORT: u16 = 42076;
const ANNOUNCE: Duration = Duration::from_millis(6500);
const BACKOFF: Duration = Duration::from_secs(8);
const LENGTH: usize = 44;

fn minute() -> u32 {
    (SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs()
        / 60) as u32
}

fn tag(id: &str, minute: u32) -> String {
    let digest = Sha256::digest(format!("visual/lan/1/{minute}/{id}"));
    let prefix = u128::from_be_bytes(digest[..16].try_into().expect("SHA256 prefix"));
    format!("{prefix:032x}")
}

fn packet(id: &str, minute: u32, port: u16) -> [u8; LENGTH] {
    let mut buf = [0; LENGTH];
    buf[..4].copy_from_slice(b"VCF1");
    buf[4..8].copy_from_slice(&minute.to_be_bytes());
    buf[8..12].copy_from_slice(&u32::from(port).to_be_bytes());
    buf[12..].copy_from_slice(tag(id, minute).as_bytes());
    buf
}

fn parse(buf: &[u8], now: u32) -> Option<(u32, u16, &str)> {
    if buf.len() != LENGTH || &buf[..4] != b"VCF1" {
        return None;
    }
    let m = u32::from_be_bytes(buf[4..8].try_into().ok()?);
    let p = u32::from_be_bytes(buf[8..12].try_into().ok()?);
    if now.abs_diff(m) > 2 || !(1024..=65535).contains(&p) {
        return None;
    }
    Some((m, p as u16, std::str::from_utf8(&buf[12..]).ok()?))
}

pub async fn run(
    id: String,
    peers: Vec<String>,
    mut addresses: Vec<SocketAddrV4>,
) -> io::Result<()> {
    addresses.retain(|a| local(a.ip()) && a.port() >= 1024);
    if peers.is_empty() || addresses.is_empty() {
        return Ok(());
    }
    let socket = Socket::new(Domain::IPV4, Type::DGRAM, Some(Protocol::UDP))?;
    socket.set_reuse_address(true)?;
    socket.set_nonblocking(true)?;
    socket.bind(&SocketAddrV4::new(Ipv4Addr::UNSPECIFIED, PORT).into())?;
    socket.set_multicast_ttl_v4(1)?;
    addresses.retain(|a| socket.join_multicast_v4(&GROUP, a.ip()).is_ok());
    if addresses.is_empty() {
        return Ok(());
    }
    let socket = UdpSocket::from_std(socket.into())?;
    let mut ticker = tokio::time::interval(ANNOUNCE);
    ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let mut buf = [0; LENGTH + 1];
    let mut last = None;
    let mut lookup = HashMap::new();
    let mut seen: HashMap<&str, Instant> = HashMap::new();
    loop {
        tokio::select! {
            _ = ticker.tick() => {
                let m=minute();
                for a in &addresses {
                    if SockRef::from(&socket).set_multicast_if_v4(a.ip()).is_ok() {
                        let _ = socket.send_to(&packet(&id,m,a.port()), (GROUP,PORT)).await;
                    }
                }
            },
            result = socket.recv_from(&mut buf) => {
                // An oversized datagram can yield WSAEMSGSIZE, not a truncated buffer.
                let (len,remote)=match result {
                    Ok(v)=>v,
                    Err(e) if e.raw_os_error()==Some(10040)=>continue,
                    Err(e)=>return Err(e),
                };
                let SocketAddr::V4(remote)=remote else {continue};
                if !local(remote.ip()){continue;}
                let now=minute();
                let Some((m,port,incoming))=parse(&buf[..len],now) else {continue};
                if last!=Some(now) {
                    lookup.clear();
                    last=Some(now);
                    for peer in &peers {
                        for i in now.saturating_sub(2)..=now.saturating_add(2) {
                            lookup.insert(tag(peer,i),(peer.as_str(),i));
                        }
                    }
                }
                let Some(&(peer,t))=lookup.get(incoming) else {continue};
                if m!=t || seen.get(peer).is_some_and(|time|time.elapsed()<BACKOFF) {continue;}
                seen.insert(peer,Instant::now());
                let address=SocketAddrV4::new(*remote.ip(),port);
                emit(json!({"event":"found","id":peer,"addresses":[address]}));
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn compatible_private_hint() {
        let id = "ab".repeat(32);
        let b = packet(&id, 2000, 43198);
        assert_eq!(
            parse(&b, 2002),
            Some((2000, 43198, "c3c62504476d457858684a15a702db2d"))
        );
        assert_ne!(b, packet(&id, 2001, 43198));
        assert_ne!(b, packet(&"cd".repeat(32), 2000, 43198));
        assert!(parse(&b, 2003).is_none());
        assert!(parse(&b[..43], 2000).is_none());
        assert!(parse(&packet(&id, 2000, 0), 2000).is_none());
        assert!(parse(&packet(&id, 2000, 80), 2000).is_none());
    }
}
