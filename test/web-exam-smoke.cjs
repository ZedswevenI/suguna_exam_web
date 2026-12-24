// Run against the development build with Playwright and Chrome installed.
// All exam API calls are fulfilled by this fixture.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createReadStream, existsSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(process.argv[2] || 'dist/zedsweven_exam_web/browser');
const mime = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.woff': 'font/woff',
};

async function main() {
  assert.ok(existsSync(path.join(root, 'index.html')), 'Build the development bundle first.');
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const local = path.resolve(root, '.' + pathname);
    const file = path.extname(local) ? local : path.join(root, 'index.html');
    if (!file.startsWith(root + path.sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome' });
    await run(browser, `http://127.0.0.1:${server.address().port}`);
  } finally {
    await browser?.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function run(browser, url) {
  const context = await browser.newContext({ userAgent: 'Chrome SEB/3.0 Fixture' });
  const sessions = new Map();
  const deadlines = new Map();
  const submissions = new Map();
  const submittedBodies = [];
  let canReceive = false;
  let tokenNumber = 0;
  const now = Date.now();
  const exam = {
    examId: 'fixture-exam', examCode: 'FIXTURE', examName: 'Fixture Exam', status: 'published',
    isLive: true, canAttempt: true, duration: 30, startTime: now - 28 * 60_000,
    endTime: now + 120_000, totalQuestions: 1, totalMarks: 4,
  };
  await context.route('**/*', async (route) => {
    const req = route.request();
    if (req.url().startsWith(url + '/')) return route.continue();
    if (!req.url().startsWith('http://localhost:3012/api/crm/exam-web/')) return route.abort();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type, authorization',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const endpoint = new URL(req.url()).pathname.replace('/api/crm/exam-web', '');
    const body = req.postDataJSON();
    const success = (data) => route.fulfill({ headers, json: { status: true, data } });
    if (endpoint === '/auth/login') {
      const id = body.regNo;
      const sessionToken = `fixture-${++tokenNumber}`;
      sessions.set(id, sessionToken);
      return success({ admissionNo: id, studentId: id, tenantId: 'fixture', batchId: 'fixture-batch', name: `Student ${id}`, sessionToken });
    }
    const token = req.headers().authorization?.replace('Bearer ', '');
    const student = [...sessions].find(([, value]) => value === token)?.[0];
    if (!student) return route.fulfill({ status: 401, headers, json: { status: false, code: 'SESSION_EXPIRED' } });
    if (endpoint === '/attempt/start' && !deadlines.has(student)) {
      deadlines.set(student, student === '30003' ? Date.now() + 4500 : exam.endTime);
    }
    const timing = {
      attemptId: `attempt-${student}`, startedAt: now,
      deadline: deadlines.get(student) || exam.endTime, serverTime: Date.now(),
    };
    switch (endpoint) {
      case '/auth/logout':
        sessions.delete(student);
        return route.fulfill({ status: 204, headers });
      case '/auth/session':
        return route.fulfill({ status: 204, headers });
      case '/student-list':
        return success([{ ...exam, isAttempted: submissions.has(student) }]);
      case '/questions/get-questions':
        return success({ ...exam, paperAccess: 'fixture-grant', sections: [{
          sectionId: 'math', sectionName: 'Math', questions: [{
            questionId: 'q1', questionType: 'mcq_single', questionHtml: 'Fixture question text',
            questionOptions: [{ key: 'A', textHtml: 'First fixture option' }, { key: 'B', textHtml: 'Second fixture option' }],
          }],
        }] });
      case '/attempt/start':
        return success(timing);
      case '/live/heartbeat':
        return route.fulfill({ headers, json: { status: true, data: { status: 'writing' }, timing } });
      case '/result/submit': {
        submittedBodies.push(body);
        if (!canReceive) return route.fulfill({ status: 503, headers, json: { status: false } });
        const receipt = { attemptId: body.attemptId, resultId: `result-${student}` };
        submissions.set(student, receipt);
        return success(receipt);
      }
      default:
        return success([]);
    }
  });

  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('dialog', (dialog) => void dialog.accept());
  async function signIn(id) {
    await page.locator('#enrolmentNo').fill(id);
    await page.getByRole('button', { name: 'Continue to Portal' }).click();
    await page.waitForURL('**/exams');
    await page.getByText('Fixture Exam', { exact: true }).first().waitFor();
  }

  await page.goto(url + '/exams');
  await page.waitForURL('**/login?returnUrl=*');
  await signIn('10001');
  await page.getByRole('button', { name: 'Start Exam' }).click();
  await page.getByPlaceholder('Enter password from invigilator').fill('fixture');
  await page.getByRole('button', { name: 'Download & Start' }).click();
  await page.waitForURL('**/instructions/exam_fixture-exam');
  await page.getByRole('button', { name: 'I Agree & Start Test' }).click();
  await page.waitForURL('**/test-player/exam_fixture-exam');
  await page.getByText('Fixture question text', { exact: true }).waitFor();
  const clock = () => page.locator('.tp-timer span').innerText();
  assert.match(await clock(), /^0[01]:[0-5]\d$|^02:00$/);
  await page.getByText('First fixture option', { exact: true }).click();
  await page.locator('.option-card.selected').waitFor();
  await page.waitForFunction(async () => {
    const request = indexedDB.open('zedsweven_exam_db');
    const db = await new Promise((resolve) => { request.onsuccess = () => resolve(request.result); });
    const saved = db.transaction('kv_store', 'readonly').objectStore('kv_store')
      .get('student/fixture/10001/exam_progress_attempt-10001');
    return new Promise((resolve) => {
      saved.onsuccess = () => {
        resolve(Object.values(saved.result?.questionsState || {}).some((q) => q.selectedAnswer === 'A'));
        db.close();
      };
    });
  });
  await page.reload();
  await page.locator('.option-card.selected').waitFor();
  assert.match(await clock(), /^0[01]:[0-5]\d$|^02:00$/);
  console.log('PASS enrolment login, paper download, instructions, schedule-capped timer and answer restore');

  await page.getByRole('button', { name: 'Submit Test', exact: true }).click();
  await page.getByPlaceholder('SUBMIT').fill('SUBMIT');
  await page.getByRole('button', { name: 'Confirm Submit' }).click();
  await page.waitForURL('**/exams');
  await page.getByText(/Answers saved on this browser/).first().waitFor();
  assert.equal(submissions.size, 0);
  assert.ok(submittedBodies.length > 0);
  assert.equal(submittedBodies[0].answers[0].answerRaw, 'A');

  await page.locator('.logout-btn').click();
  await signIn('20002');
  assert.equal(await page.getByText(/Answers saved on this browser/).count(), 0);
  await page.goto(url + '/test-player/exam_fixture-exam');
  await page.getByText(/This paper is not available/).waitFor();
  await page.getByRole('button', { name: 'Back to exams' }).click();
  await page.locator('.logout-btn').click();
  await signIn('10001');
  await page.getByText(/Answers saved on this browser/).first().waitFor();
  canReceive = true;
  await page.getByRole('button', { name: 'Retry upload' }).click();
  await page.getByRole('button', { name: 'View Responses' }).first().waitFor();
  assert.equal(submissions.size, 1);
  assert.equal(submissions.get('10001').attemptId, 'attempt-10001');
  assert.deepEqual(submittedBodies.at(-1).answers, submittedBodies[0].answers);
  console.log('PASS failed upload stays queued, different student is isolated, owner retry returns one receipt');

  const replacement = await context.newPage();
  await replacement.goto(url + '/login');
  await replacement.locator('#enrolmentNo').fill('10001');
  await replacement.getByRole('button', { name: 'Continue to Portal' }).click();
  await replacement.waitForURL('**/exams');
  await page.goto(url + '/exams');
  await page.waitForURL('**/login?reason=session_expired*');
  await replacement.close();
  console.log('PASS a new enrolment sign-in invalidates the previous web session');

  await signIn('30003');
  await page.getByRole('button', { name: 'Start Exam' }).click();
  await page.getByPlaceholder('Enter password from invigilator').fill('fixture');
  await page.getByRole('button', { name: 'Download & Start' }).click();
  await page.getByRole('button', { name: 'I Agree & Start Test' }).click();
  await page.getByText('Fixture question text', { exact: true }).waitFor();
  await page.getByText('Second fixture option', { exact: true }).click();
  await context.setOffline(true);
  await page.waitForURL('**/exams');
  await page.getByText(/Answers saved on this browser/).first().waitFor();
  assert.equal(submissions.has('30003'), false);
  await context.setOffline(false);
  await page.getByRole('button', { name: 'View Responses' }).first().waitFor();
  assert.equal(submissions.get('30003').attemptId, 'attempt-30003');
  assert.equal(submittedBodies.at(-1).answers[0].answerRaw, 'B');
  console.log('PASS deadline submits while offline and reconnect uploads the saved answer');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
