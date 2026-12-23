"""A pretend RTSP camera (TCP only) that plays the clips from make_clips.py.

    python3 server.py CLIPS_DIR [port]

While it runs, control it with files in CLIPS_DIR:
    echo 2 > holes     show two bullet holes (the change comes at the end of the current 2 s clip)
    echo 1 > stall     stop sending pictures; delete the file to go on
"""
import base64
import glob
import re
import socket
import struct
import sys
import threading
import time

FOLDER = sys.argv[1]
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8599
MTU = 1400


def nal_units(path):
    data = open(path, 'rb').read()
    return [n for n in (part.rstrip(b'\0') for part in re.split(b'\0\0\0?\1', data)) if n]


CLIPS = [nal_units(p) for p in sorted(glob.glob(f'{FOLDER}/holes-*.h264'))]
SPS = next(n for n in CLIPS[0] if n[0] & 31 == 7)
PPS = next(n for n in CLIPS[0] if n[0] & 31 == 8)
SDP = ('v=0\r\no=- 1 1 IN IP4 0.0.0.0\r\ns=test\r\nt=0 0\r\nm=video 0 RTP/AVP 96\r\nc=IN IP4 0.0.0.0\r\n'
       'a=control:track1\r\na=rtpmap:96 H264/90000\r\n'
       f'a=fmtp:96 packetization-mode=1;profile-level-id={SPS[1:4].hex()};'
       f'sprop-parameter-sets={base64.b64encode(SPS).decode()},{base64.b64encode(PPS).decode()}\r\n')


def flag(name):
    try:
        return int(open(f'{FOLDER}/{name}').read().strip() or 0)
    except (OSError, ValueError):
        return 0


def fragments(nal):
    """The RTP payloads for one NAL unit, split (FU-A) when it does not fit a packet."""
    if len(nal) < MTU:
        return [nal]
    kind, size, out = nal[0] & 31, MTU - 2, []
    for i in range(1, len(nal), size):
        start, end = i == 1, i + size >= len(nal)
        out.append(bytes([nal[0] & 0xE0 | 28, start << 7 | end << 6 | kind]) + nal[i:i + size])
    return out


def play(client):
    sequence = timestamp = 0
    due = time.time()
    shown = None
    try:
        while True:
            holes = min(flag('holes'), len(CLIPS) - 1)
            if holes != shown:
                print(f'{time.time():.3f} showing {holes} holes', flush=True)
                shown = holes
            for nal in CLIPS[holes]:
                while flag('stall'):
                    time.sleep(0.1)
                    due = time.time()
                kind = nal[0] & 31
                if kind in (6, 9):
                    continue
                picture = kind in (1, 5)
                parts = fragments(nal)
                out = b''
                for i, part in enumerate(parts):
                    marker = 0x80 if picture and i == len(parts) - 1 else 0
                    packet = struct.pack('!BBHII', 0x80, 96 | marker, sequence & 0xFFFF, timestamp & 0xFFFFFFFF, 7) + part
                    out += b'$\0' + struct.pack('!H', len(packet)) + packet
                    sequence += 1
                client.sendall(out)
                if picture:
                    timestamp += 3600
                    due += 0.04
                    time.sleep(max(0, due - time.time()))
    except OSError:
        print(time.strftime('%X'), 'client gone', flush=True)


def answer(client, head):
    method = head.split()[0]
    print(time.strftime('%X'), head.split('\r\n')[0], flush=True)
    headers, body = '', ''
    if method == 'OPTIONS':
        headers = 'Public: OPTIONS, DESCRIBE, SETUP, PLAY, TEARDOWN, GET_PARAMETER\r\n'
    elif method == 'DESCRIBE':
        body = SDP
        headers = f'Content-Type: application/sdp\r\nContent-Length: {len(body)}\r\n'
    elif method == 'SETUP':
        headers = 'Transport: RTP/AVP/TCP;unicast;interleaved=0-1\r\nSession: 1;timeout=60\r\n'
    elif method == 'PLAY':
        headers = 'Session: 1\r\nRTP-Info: url=track1;seq=0;rtptime=0\r\nRange: npt=0.000-\r\n'
    cseq = re.search(r'CSeq: *(\d+)', head, re.I)[1]
    client.sendall(f'RTSP/1.0 200 OK\r\nCSeq: {cseq}\r\n{headers}\r\n{body}'.encode())
    if method == 'PLAY':
        threading.Thread(target=play, args=(client,), daemon=True).start()
    return method != 'TEARDOWN'


def serve(client):
    buffer = b''
    try:
        while data := client.recv(4096):
            buffer += data
            while buffer:
                if buffer[:1] == b'$':  # RTCP from the player; not needed
                    if len(buffer) < 4 or len(buffer) < (size := 4 + struct.unpack('!H', buffer[2:4])[0]):
                        break
                    buffer = buffer[size:]
                elif b'\r\n\r\n' in buffer:
                    head, buffer = buffer.split(b'\r\n\r\n', 1)
                    if not answer(client, head.decode()):
                        client.close()
                        return
                else:
                    break
    except OSError:
        pass


server = socket.socket()
server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
server.bind(('0.0.0.0', PORT))
server.listen()
print(f'ready on port {PORT}, {len(CLIPS) - 1} holes at most', flush=True)
while True:
    threading.Thread(target=serve, args=(server.accept()[0],), daemon=True).start()
