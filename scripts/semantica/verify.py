"""Engineering check only. No package access or RECORD scan on regular searches."""
import base64
import hashlib
import importlib.metadata as md
from pathlib import Path
import platform
import subprocess
import sys
from packaging.utils import canonicalize_name

def require(condition, name):
    if not condition:
        raise RuntimeError(name)

def verify():
    key = {('Darwin','arm64'):'macos-arm64',('Linux','x86_64'):'linux-x64'}[(platform.system(),platform.machine())]
    lock = Path(__file__).with_name(key+'.lock')
    require(sys.version_info[:3] == (3,12,14) and sys.prefix != sys.base_prefix, 'private interpreter')
    pins = dict(line.split(' ')[0].split('==') for line in lock.read_text().splitlines() if not line.startswith('#'))
    installed = {canonicalize_name(d.name): d.version for d in md.distributions()}
    require(installed == {canonicalize_name(k):v for k,v in pins.items()}, 'exact closure')
    require(pins['semantica']=='0.7.0', 'incorrect target')
    count = 0
    for name in pins:
        dist = md.distribution(name)
        for file in dist.files:
            if file.hash is None:
                continue
            path = Path(file.locate())
            require(path.resolve().is_relative_to(Path(sys.prefix).resolve()), name+' import root')
            digest = hashlib.new(file.hash.mode,path.read_bytes()).digest()
            require(base64.urlsafe_b64encode(digest).decode().rstrip('=') == file.hash.value, str(file))
            count += 1
    subprocess.run([sys.executable,'-I','-m','pip','--isolated','check'],check=True)
    import semantica
    require(Path(semantica.__file__).resolve() == Path(md.distribution('semantica').locate_file('semantica/__init__.py')).resolve(), 'import mismatch')
    print(key,sys.version.split()[0],len(installed),'distributions',count,'files',semantica.__file__,installed['semantica'])

if __name__ == '__main__':
    verify()
