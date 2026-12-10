set -e
bash scripts/run-with-node.sh npm run typecheck
bash scripts/run-with-node.sh npm run check:boundaries
bash scripts/run-with-node.sh node --test --test-concurrency=1 tests/server/*.test.ts tests/client/*.test.ts tests/engineering/*.test.mjs
bash scripts/run-with-node.sh npm run build
bash scripts/run-with-node.sh npm run smoke
bash scripts/run-with-node.sh npm audit --audit-level=high
python3 scripts/check-v010-coverage.py --write
