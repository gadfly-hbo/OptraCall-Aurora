"""Local verification only: reduce CPU-derived thread demand for this process and its descendants."""
import os,sys,json
allowed=sorted(os.sched_getaffinity(0));selected=allowed[0]
os.sched_setaffinity(0,{selected})
with open(sys.argv[1],'w') as f:json.dump({'pid':os.getpid(),'before':allowed,'after':sorted(os.sched_getaffinity(0)),'scope':'this validation process and subsequently created descendants only'},f,indent=2)
os.execvp(sys.argv[2],sys.argv[2:])
