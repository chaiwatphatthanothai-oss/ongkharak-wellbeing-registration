CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE users (
 id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
 display_name TEXT NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','manager','staff')),
 permissions TEXT NOT NULL DEFAULT '[]', active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL
);
CREATE TABLE auth_sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), csrf_token TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE login_attempts (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_start INTEGER NOT NULL);
CREATE TABLE projects (
 id INTEGER PRIMARY KEY, fiscal_year INTEGER NOT NULL CHECK(fiscal_year BETWEEN 2400 AND 2999),
 name TEXT NOT NULL, owner TEXT, budget_satang INTEGER CHECK(budget_satang IS NULL OR (typeof(budget_satang)='integer' AND budget_satang>=0)),
 overspend_policy TEXT NOT NULL DEFAULT 'block' CHECK(overspend_policy IN ('block','reason')),
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','active','closed')), version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE areas (id INTEGER PRIMARY KEY, name TEXT NOT NULL, district TEXT, province TEXT);
CREATE TABLE cohorts (
 id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), area_id INTEGER NOT NULL REFERENCES areas(id), name TEXT NOT NULL,
 start_date TEXT, end_date TEXT, capacity INTEGER CHECK(capacity IS NULL OR capacity>0), curriculum_version TEXT,
 completion_policy TEXT, version INTEGER NOT NULL DEFAULT 1, CHECK(end_date IS NULL OR start_date IS NULL OR end_date>=start_date)
);
CREATE TABLE assignments (user_id INTEGER NOT NULL REFERENCES users(id), project_id INTEGER REFERENCES projects(id), cohort_id INTEGER REFERENCES cohorts(id), CHECK((project_id IS NOT NULL)+(cohort_id IS NOT NULL)=1));
CREATE UNIQUE INDEX assignment_project ON assignments(user_id,project_id) WHERE project_id IS NOT NULL;
CREATE UNIQUE INDEX assignment_cohort ON assignments(user_id,cohort_id) WHERE cohort_id IS NOT NULL;
CREATE TABLE member_counters (fiscal_year INTEGER PRIMARY KEY, next_sequence INTEGER NOT NULL CHECK(next_sequence>0));
CREATE TABLE members (
 id INTEGER PRIMARY KEY, first_project_id INTEGER NOT NULL REFERENCES projects(id), fiscal_year INTEGER NOT NULL,
 sequence_no INTEGER NOT NULL, member_number TEXT NOT NULL UNIQUE, prefix TEXT, first_name TEXT NOT NULL, last_name TEXT,
 no_last_name INTEGER NOT NULL DEFAULT 0, preferred_name TEXT, sex TEXT,
 birth_precision TEXT NOT NULL DEFAULT 'unknown' CHECK(birth_precision IN ('exact','year_only','age_reported','unknown')),
 birth_date TEXT, birth_year_be INTEGER, reported_age INTEGER, age_reported_on TEXT,
 village TEXT, address TEXT, phone TEXT, contact_owner TEXT, emergency_contact TEXT, background TEXT,
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive','deceased')), version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL, created_by INTEGER NOT NULL REFERENCES users(id), UNIQUE(fiscal_year,sequence_no),
 CHECK(length(trim(first_name))>0), CHECK(no_last_name=1 OR length(trim(last_name))>0)
);
CREATE INDEX member_names ON members(first_name,last_name);
CREATE TRIGGER immutable_number BEFORE UPDATE OF member_number,fiscal_year,sequence_no,first_project_id ON members BEGIN SELECT RAISE(ABORT,'immutable member number'); END;
CREATE TABLE enrollments (
 id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id), cohort_id INTEGER NOT NULL REFERENCES cohorts(id),
 enrolled_at TEXT NOT NULL, effective_from TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','withdrawn','cancelled')),
 version INTEGER NOT NULL DEFAULT 1, UNIQUE(member_id,cohort_id)
);
CREATE TABLE enrollment_history (
 id INTEGER PRIMARY KEY, enrollment_id INTEGER NOT NULL REFERENCES enrollments(id), status TEXT NOT NULL CHECK(status IN ('active','withdrawn','cancelled')),
 valid_from TEXT NOT NULL, valid_to TEXT, reason TEXT, actor_id INTEGER NOT NULL REFERENCES users(id), CHECK(valid_to IS NULL OR valid_to>=valid_from)
);
CREATE UNIQUE INDEX enrollment_current ON enrollment_history(enrollment_id) WHERE valid_to IS NULL;
CREATE INDEX enrollment_scope ON enrollments(cohort_id,member_id);
CREATE TABLE courses (
 id INTEGER PRIMARY KEY, cohort_id INTEGER NOT NULL REFERENCES cohorts(id), sequence_no INTEGER NOT NULL,
 title TEXT NOT NULL, domain TEXT NOT NULL CHECK(domain IN ('physical','mental','social','wisdom')),
 objectives TEXT, methods TEXT, materials TEXT, faculty TEXT, instructors TEXT, review_note TEXT,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','ready')), version INTEGER NOT NULL DEFAULT 1, UNIQUE(cohort_id,sequence_no)
);
CREATE TABLE sessions (
 id INTEGER PRIMARY KEY, course_id INTEGER NOT NULL REFERENCES courses(id), scheduled_start TEXT NOT NULL, scheduled_end TEXT NOT NULL,
 location TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'regular' CHECK(type IN ('regular','makeup')),
 makeup_for_id INTEGER REFERENCES sessions(id), status TEXT NOT NULL DEFAULT 'planned' CHECK(status IN ('planned','open','closed','cancelled')),
 version INTEGER NOT NULL DEFAULT 1, closed_at TEXT, closed_by INTEGER REFERENCES users(id), CHECK(scheduled_end>scheduled_start)
);
CREATE INDEX session_dates ON sessions(scheduled_start,status);
CREATE TABLE attendance (
 id INTEGER PRIMARY KEY, enrollment_id INTEGER NOT NULL REFERENCES enrollments(id), session_id INTEGER NOT NULL REFERENCES sessions(id),
 status TEXT NOT NULL CHECK(status IN ('present','absent','excused','void')), event_at TEXT, recorded_at TEXT NOT NULL,
 recorded_by INTEGER NOT NULL REFERENCES users(id), source TEXT NOT NULL CHECK(source IN ('live','manual')), reason TEXT,
 version INTEGER NOT NULL DEFAULT 1, UNIQUE(enrollment_id,session_id)
);
CREATE TRIGGER attendance_cohort BEFORE INSERT ON attendance WHEN
 (SELECT cohort_id FROM enrollments WHERE id=NEW.enrollment_id) != (SELECT c.cohort_id FROM courses c JOIN sessions s ON s.course_id=c.id WHERE s.id=NEW.session_id)
 BEGIN SELECT RAISE(ABORT,'attendance cohort mismatch'); END;
CREATE INDEX attendance_session ON attendance(session_id,status);
CREATE TABLE attendance_revisions (id INTEGER PRIMARY KEY, attendance_id INTEGER NOT NULL REFERENCES attendance(id), previous_status TEXT NOT NULL, new_status TEXT NOT NULL, previous_event_at TEXT, new_event_at TEXT, reason TEXT NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id), occurred_at TEXT NOT NULL);
CREATE TABLE session_eligibility (session_id INTEGER NOT NULL REFERENCES sessions(id), enrollment_id INTEGER NOT NULL REFERENCES enrollments(id), basis_at TEXT NOT NULL, PRIMARY KEY(session_id,enrollment_id));
CREATE TABLE subactivities (id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES sessions(id), title TEXT NOT NULL, description TEXT, lead_name TEXT);
CREATE TABLE allocations (
 id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), course_id INTEGER REFERENCES courses(id), subactivity_id INTEGER REFERENCES subactivities(id),
 scope TEXT NOT NULL CHECK(scope IN ('central','course','subactivity')), amount_satang INTEGER NOT NULL CHECK(typeof(amount_satang)='integer' AND amount_satang>=0),
 version INTEGER NOT NULL DEFAULT 1,
 CHECK((scope='central' AND course_id IS NULL AND subactivity_id IS NULL) OR (scope='course' AND course_id IS NOT NULL AND subactivity_id IS NULL) OR (scope='subactivity' AND course_id IS NOT NULL AND subactivity_id IS NOT NULL))
);
CREATE UNIQUE INDEX allocation_central ON allocations(project_id) WHERE scope='central';
CREATE UNIQUE INDEX allocation_course ON allocations(course_id) WHERE scope='course';
CREATE UNIQUE INDEX allocation_activity ON allocations(subactivity_id) WHERE scope='subactivity';
CREATE TABLE expenses (
 id INTEGER PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES projects(id), course_id INTEGER REFERENCES courses(id), subactivity_id INTEGER REFERENCES subactivities(id),
 scope TEXT NOT NULL CHECK(scope IN ('central','course','subactivity')), category TEXT NOT NULL, spent_on TEXT NOT NULL, description TEXT NOT NULL,
 amount_satang INTEGER NOT NULL CHECK(typeof(amount_satang)='integer' AND amount_satang>0), evidence_ref TEXT,
 status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','posted','void')), recorded_by INTEGER NOT NULL REFERENCES users(id),
 posted_by INTEGER REFERENCES users(id), posted_at TEXT, void_reason TEXT, version INTEGER NOT NULL DEFAULT 1,
 CHECK((scope='central' AND course_id IS NULL AND subactivity_id IS NULL) OR (scope='course' AND course_id IS NOT NULL AND subactivity_id IS NULL) OR (scope='subactivity' AND course_id IS NOT NULL AND subactivity_id IS NOT NULL))
);
CREATE INDEX expense_scope ON expenses(project_id,status,spent_on);
CREATE TABLE privacy_policies (id INTEGER PRIMARY KEY, version TEXT NOT NULL UNIQUE, purpose TEXT NOT NULL, basis_type TEXT NOT NULL CHECK(basis_type IN ('consent','other')), authority_reference TEXT NOT NULL, retention_rule TEXT NOT NULL, contact TEXT NOT NULL, approved_by TEXT NOT NULL, valid_from TEXT NOT NULL, valid_to TEXT, created_by INTEGER NOT NULL REFERENCES users(id));
CREATE TABLE consents (id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id), policy_id INTEGER NOT NULL REFERENCES privacy_policies(id), status TEXT NOT NULL CHECK(status IN ('active','withdrawn')), capture_method TEXT NOT NULL, evidence_ref TEXT NOT NULL, representative_name TEXT, authority_basis TEXT, given_at TEXT NOT NULL, withdrawn_at TEXT, collected_by INTEGER NOT NULL REFERENCES users(id));
CREATE TABLE health_snapshots (id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id), policy_id INTEGER NOT NULL REFERENCES privacy_policies(id), recorded_on TEXT NOT NULL, source_type TEXT NOT NULL, verification_status TEXT NOT NULL, encrypted_payload TEXT NOT NULL, entered_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);
CREATE INDEX health_member_date ON health_snapshots(member_id,recorded_on DESC);
CREATE TABLE assessment_definitions (id INTEGER PRIMARY KEY, name TEXT NOT NULL, version TEXT NOT NULL, schema_json TEXT NOT NULL, approved_by TEXT, status TEXT NOT NULL DEFAULT 'draft');
CREATE TABLE assessment_events (id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id), definition_id INTEGER NOT NULL REFERENCES assessment_definitions(id), phase TEXT NOT NULL, assessed_at TEXT NOT NULL, encrypted_answers TEXT NOT NULL, assessor_id INTEGER REFERENCES users(id));
CREATE TABLE data_requests (id INTEGER PRIMARY KEY, member_id INTEGER NOT NULL REFERENCES members(id), request_type TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', reason TEXT NOT NULL, created_at TEXT NOT NULL, actor_id INTEGER NOT NULL REFERENCES users(id));
CREATE TABLE audit_events (id INTEGER PRIMARY KEY, actor_id INTEGER REFERENCES users(id), action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, reason TEXT, metadata TEXT NOT NULL DEFAULT '{}', occurred_at TEXT NOT NULL);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_events BEGIN SELECT RAISE(ABORT,'append only audit'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_events BEGIN SELECT RAISE(ABORT,'append only audit'); END;
CREATE TABLE idempotency (actor_id INTEGER NOT NULL REFERENCES users(id), route TEXT NOT NULL, key TEXT NOT NULL, request_hash TEXT NOT NULL, response_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY(actor_id,route,key));
