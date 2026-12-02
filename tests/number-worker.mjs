import { workerData, parentPort } from "node:worker_threads";
import { openDatabase, transaction } from "../server/db.mjs";
import { Service } from "../server/service.mjs";
const { path, user, index, project, cohort } = workerData,
  db = openDatabase(path),
  s = new Service(db, user);
const member = transaction(db, () =>
  s.createMember({
    project_id: project,
    cohort_id: cohort,
    first_name: "Concurrent " + String(index).padStart(2, "0"),
    last_name: "Test",
  }),
);
db.close();
parentPort.postMessage(member.member_number);
