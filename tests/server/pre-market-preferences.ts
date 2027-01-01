import type {DatabaseSync} from 'node:sqlite';
import {LOCAL_SETTINGS_SCHEMA} from '../../src/server/workspace-hub-schema.ts';

// Only fixtures reconstructed from a current store. Versions 26–32 accepted two channels.
export function useLegacyPreferences(db:DatabaseSync){
 db.exec('DROP TABLE gsa_intents;DROP TABLE gsa_bindings;DROP TABLE gsa_decisions;DROP TABLE gsa_conflicts;DROP TABLE gsa_revisions;DROP TABLE gsa_drafts;DROP TABLE memory_links;DROP TABLE memory_versions;DROP TABLE IF EXISTS assistant_preferences;DROP TABLE IF EXISTS assistant_usage;DROP TABLE agent_mail_records; ALTER TABLE local_settings RENAME TO temp_preferences;'+LOCAL_SETTINGS_SCHEMA+
  'INSERT INTO local_settings SELECT * FROM temp_preferences; DROP TABLE temp_preferences;');
}
