"""One offline guest, one task. Only the privileged guest broker owns the serial channel."""
import base64, json, os, pathlib, resource, signal, stat, subprocess, tempfile
from pathlib import Path

def reply(value):
    print('AURORA '+json.dumps(value, ensure_ascii=True, separators=(',',':')), flush=True)

def read():
    line = os.sys.stdin.buffer.readline(1_000_001)
    if not line.endswith(b'\n'):
        raise EOFError
    return json.loads(line)

def restrict():
    for key, limit in [(resource.RLIMIT_NPROC,96),(resource.RLIMIT_NOFILE,256),
                       (resource.RLIMIT_FSIZE,32<<20),(resource.RLIMIT_CORE,0)]:
        resource.setrlimit(key,(limit,limit))
    os.umask(0o077)

def artifact(name):
    # Read an exact regular entry. Never follow a symlink or open a device or FIFO.
    if name not in ('result.xlsx','chart.png','report.md','result.csv'):
        raise ValueError
    with os.fdopen(os.open('/task/'+name,os.O_NOFOLLOW|os.O_NONBLOCK|os.O_RDONLY),'rb') as f:
        info=os.fstat(f.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_nlink!=1 or info.st_uid!=65534 or not 0<info.st_size<=500000:
            raise ValueError
        data=f.read(500001)
        if len(data)!=info.st_size or os.fstat(f.fileno()).st_mtime_ns!=info.st_mtime_ns:
            raise ValueError
        return base64.b64encode(data).decode()

def run(command, engine):
    args={'python':['python3','-I','-c'],'node':['node','-e'],'shell':['/bin/sh','-c']}[engine]
    with tempfile.TemporaryFile(dir='/tmp') as out:
        child=subprocess.Popen(['/sbin/su-exec','65534:65534',*args,command['code']],
            env={'HOME':'/task','TMPDIR':'/task','PATH':'/usr/bin:/bin','LANG':'C.UTF-8'},
            cwd='/task', stdin=subprocess.DEVNULL, stdout=out, stderr=out,
            close_fds=True, start_new_session=True, preexec_fn=restrict)
        try:
            child.wait(timeout=45)
        finally:
            try: os.killpg(child.pid,signal.SIGKILL)
            except ProcessLookupError: pass
        out.seek(0)
        data=out.read(32769)
        if len(data)>32768: raise OverflowError
        return dict(code=child.returncode,output=data.decode(errors='replace'),
                    file=artifact(command['file']) if not child.returncode and command['file'] else '')

reply('ready')
setup=read()
for i,data in enumerate(setup['inputs'],1):
    path=Path('/input/'+str(i)+'.csv')
    with path.open('xb') as f: f.write(base64.b64decode(data,validate=True))
    path.chmod(0o444)
reply('mounted')
for i in range(33):
    command=read()
    if command=='stop': break
    try:
        reply(run(command,setup['engine']))
    except (ValueError,OSError):
        reply({'code':125,'output':'Invalid command or file','file':''})
    except (subprocess.TimeoutExpired,OverflowError):
        reply('limit')
        break
