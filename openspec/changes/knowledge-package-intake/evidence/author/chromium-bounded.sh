#!/bin/sh
exec /usr/bin/chromium --renderer-process-limit=1 --disable-gpu --in-process-gpu "$@"
