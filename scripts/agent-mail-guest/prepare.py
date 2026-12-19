"""Build only from the pinned Alpine 3.25.1 arm64 cache, in a new private directory."""
import gzip, hashlib, json, os, shutil, struct, subprocess, sys, tempfile
from pathlib import Path
base=Path(__file__).resolve().parent
cache, target=map(lambda p:Path(p).absolute(),sys.argv[1:])
os.umask(0o077)

def checked(name,sha):
    path=cache/name
    if hashlib.sha256(path.read_bytes()).hexdigest()!=sha: raise ValueError(name)
    return path

iso=checked('alpine-virt-3.25.1-aarch64.iso','cf1d3e11b10a910f56c09f5c72209f895ad568cc1bf05518958c3d1675bd4ebd')
mini=checked('alpine-minirootfs-3.25.1-aarch64.tar.gz','ec3045bc27d4fdb0a6f4405f7f8a71058477832225c03f853f062e949d442964')
files=[checked('main/APKINDEX.tar.gz','e8b4840495590c9a7c174cbf0b7dbbea17c2ad21de629b8e7955f9acf64b12fc'),
       checked('community/APKINDEX.tar.gz','22226de4e24f918697e2052399a12ee30c851adedd5eea83cc610e7989816d91')]
for line in (base/'packages.lock').read_text().splitlines():
    sha,name,_=line.split('  ',2)
    files.append(checked(name,sha))
target.mkdir(mode=0o700)
def call(*args,**kw): subprocess.run(args,check=True,**kw)
with tempfile.TemporaryDirectory(dir=target) as td:
    tmp=Path(td)
    call('/usr/bin/tar','xf',iso,'boot/vmlinuz-virt','boot/initramfs-virt',cwd=tmp)
    data=(tmp/'boot/vmlinuz-virt').read_bytes()
    start,size=struct.unpack_from('<II',data,8)
    image=gzip.decompress(data[start:start+size])
    if hashlib.sha256(image).hexdigest()!='9704c5270982d8e4fabf85a9aa3a0457c130c582be47ec1b8396e784486a779a':
        raise ValueError('kernel')
    (target/'Image').write_bytes(image)
    root=tmp/'root'
    root.mkdir()
    call('/usr/bin/tar','-xpf',mini,'--no-same-owner',cwd=root)
    modules=['drivers/block/virtio_blk','fs/ext4/ext4','fs/mbcache','fs/jbd2/jbd2','lib/crc/crc16']
    call('/usr/bin/tar','xf',tmp/'boot/initramfs-virt',*['usr/lib/modules/7.3.9-0-virt/kernel/'+x+'.ko' for x in modules],cwd=root)
    for f in files:
        dest=root/'repo'/f.parent.name/'aarch64'
        dest.mkdir(exist_ok=True,parents=True)
        shutil.copyfile(f,dest/f.name)
    for name in ['init','broker.py']: shutil.copyfile(base/name,root/name)
    (root/'init').chmod(0o700)
    with (target/'root.gz').open('xb') as out:
        call('/bin/bash','-euo','pipefail','-c','/usr/bin/find . | COPYFILE_DISABLE=1 /usr/bin/cpio -o -H newc -R 0:0 | /usr/bin/gzip -1',cwd=root,stdout=out)
call('/usr/bin/swiftc',base/'Host.swift','-o',target/'guest')
call('/usr/bin/codesign','--sign','-','--entitlements',base/'virtualization.plist',target/'guest')
call('/usr/bin/codesign','--verify','--strict',target/'guest')
names=['guest','Image','root.gz']
for name in names:(target/name).chmod(0o500 if name=='guest' else 0o400)
(target/'manifest.json').write_text(json.dumps({name:hashlib.sha256((target/name).read_bytes()).hexdigest() for name in names}))
