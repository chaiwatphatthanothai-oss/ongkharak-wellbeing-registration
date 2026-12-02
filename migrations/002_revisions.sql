CREATE TABLE entity_revisions (
 id INTEGER PRIMARY KEY, resource_type TEXT NOT NULL, resource_id INTEGER NOT NULL,
 previous_version INTEGER NOT NULL, previous_json TEXT NOT NULL, reason TEXT NOT NULL,
 actor_id INTEGER NOT NULL REFERENCES users(id), occurred_at TEXT NOT NULL
);
CREATE INDEX entity_revision_resource ON entity_revisions(resource_type,resource_id);
CREATE TRIGGER revision_no_update BEFORE UPDATE ON entity_revisions BEGIN SELECT RAISE(ABORT,'append only revision'); END;
CREATE TRIGGER revision_no_delete BEFORE DELETE ON entity_revisions BEGIN SELECT RAISE(ABORT,'append only revision'); END;
CREATE TRIGGER health_no_update BEFORE UPDATE ON health_snapshots BEGIN SELECT RAISE(ABORT,'immutable snapshot'); END;
