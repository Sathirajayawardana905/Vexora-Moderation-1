const fs = require('node:fs');
const path = require('node:path');
const file = path.join(process.cwd(), 'data', 'requests.json');

function load() {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify({ nextId: 1, requests: [] }, null, 2));
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function save(data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data, null, 2));
  fs.renameSync(temp, file);
}
function createRequest(item) {
  const db = load();
  const request = { id: String(db.nextId++), status: 'pending', createdAt: new Date().toISOString(), ...item };
  db.requests.push(request);
  save(db);
  return request;
}
function getRequest(id) { return load().requests.find(r => r.id === String(id)); }
function updateRequest(id, patch) {
  const db = load();
  const item = db.requests.find(r => r.id === String(id));
  if (!item) return null;
  Object.assign(item, patch);
  save(db);
  return item;
}
function pendingRequests() { return load().requests.filter(r => r.status === 'pending'); }
module.exports = { createRequest, getRequest, updateRequest, pendingRequests };
