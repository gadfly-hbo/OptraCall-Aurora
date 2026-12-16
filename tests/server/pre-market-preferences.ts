import type {DatabaseSync} from 'node:sqlite';
import {LOCAL_SETTINGS_SCHEMA} from '../../src/server/workspace-hub-schema.ts';

// Only fixtures reconstructed from a current store. Versions 26–32 accepted two channels.
export function useLegacyPreferences(db:DatabaseSync){
 db.exec('ALTER TABLE local_settings RENAME TO temp_preferences;'+LOCAL_SETTINGS_SCHEMA+
  'INSERT INTO local_settings SELECT * FROM temp_preferences; DROP TABLE temp_preferences;');
}
