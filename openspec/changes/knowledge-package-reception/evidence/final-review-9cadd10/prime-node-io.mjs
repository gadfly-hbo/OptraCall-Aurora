// Local resource diagnostic only: initialize the one public Node fs worker before Chromium.
// No product, vendor, network, request, assertion or timeout changes.
import {stat} from 'node:fs/promises';
await stat(import.meta.filename);
