"""Original short, non-looping UI cues. Authoring only, requires numpy and soundfile."""
from pathlib import Path
import numpy as np
import soundfile as sf
import json

root = Path(__file__).resolve().parents[1] / 'src' / 'shared' / 'art'
(root / 'sounds').mkdir(exist_ok=True)
events = {}
for name, duration, voices in [
    ('crystal', .78, [(0, 1174.66, 1, 7), (.064, 1760, .66, 7), (.116, 2349, .28, 8)]),
    ('bell', .90, [(0, 783.99, 1, 6), (0, 1575.2, .4, 10), (0, 2113, .11, 12), (.03, 790, .23, 8)]),
    ('chime', .52, [(0, 659.26, 1, 13), (.062, 987.77, .87, 12), (.118, 1318.51, .75, 12)]),
    ('click', .12, [(0, 480, 1, 66), (.011, 1320, .51, 72), (.016, 2011, .17, 91)])
]:
    time = np.arange(round(duration * 44100)) / 44100
    y = np.zeros_like(time)
    for start, freq, gain, decay in voices:
        t = np.maximum(0, time - start)
        env = np.minimum(1, t / .003) * np.exp(-t * decay)
        y += gain * env * np.sin(2 * np.pi * freq * t + .13 * np.sin(t * 61))
    y *= np.clip((duration - time) / .026, 0, 1) * (.44 / np.max(np.abs(y)))
    sf.write(root / 'sounds' / (name + '.ogg'), y, 44100, subtype='VORBIS')
    events['studio.' + name] = {'replace': True, 'sounds': ['visualsfabric:' + name]}
(root / 'sounds.json').write_text(json.dumps(events, indent=2) + '\n', encoding='utf8')
