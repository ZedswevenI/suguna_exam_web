// Run against a local build with Playwright and Chrome. Use --production for a release bundle.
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
  assert.ok(existsSync(path.join(root, 'index.html')), 'Build the browser bundle first.');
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
  const standard = process.argv.includes('--fullscreen');
  const api = process.argv.includes('--production') ? 'https://portalapi.z7i.in' : 'http://localhost:3012';
  const context = await browser.newContext({
    ...(!standard && { userAgent: 'Chrome SEB/3.0 Fixture' }),
    ...(process.argv.includes('--mobile') && { viewport: { width: 390, height: 844 }, hasTouch: true }),
    serviceWorkers: 'block',
  });
  let liveStatus = 'writing';
  const sessions = new Map();
  const deadlines = new Map();
  const drafts = new Map();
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
    if (!req.url().startsWith(api + '/api/crm/exam-web/')) return route.abort();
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
      attemptId: `attempt-${student}`, shuffleVersion: 1, startedAt: now,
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
      case '/attempt/draft': {
        const draft = drafts.get(student) || { version: 0, snapshot: null };
        if (body.snapshot) {
          assert.equal(body.version, draft.version);
          drafts.set(student, { version: draft.version + 1, snapshot: body.snapshot });
        }
        return route.fulfill({ headers, json: { status: true, ...(drafts.get(student) || draft) } });
      }
      case '/live/pause':
        liveStatus = 'paused';
        return success({ status: liveStatus });
      case '/live/heartbeat':
        return route.fulfill({ headers, json: { status: true, data: { status: liveStatus }, timing } });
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
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  async function logout() {
    const menu = page.getByRole('button', { name: 'Open navigation' });
    if (await menu.isVisible()) await menu.click();
    await page.locator('.logout-btn').click();
  }
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(20000);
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
  if (!standard) {
    const checked = [];
    page.on('request', request => {
      if (request.method() === 'POST' && /\/(bookmarkqns\/(create|delete)|reportqns\/create)$/.test(request.url()))
        checked.push(request.postDataJSON().questionId);
    });
    await page.getByTitle('Bookmark question').click();
    await page.locator('.tp-icon-btn--bookmarked').click();
    await page.locator('.tp-icon-btn--bookmarked').waitFor({ state:'detached' });
    await page.getByTitle('Report issue').click();
    await page.getByPlaceholder('Describe the issue...').fill('Synthetic verification');
    await page.getByRole('button', { name:'Submit Report' }).click();
    await page.getByPlaceholder('Describe the issue...').waitFor({ state:'detached' });
    assert.deepEqual(checked, ['q1','q1','q1']);
    console.log('PASS bookmark, remove, report preserve original question ID');
  }
  if (standard) {
    const returnButton = page.getByRole('button', { name: 'Return to Exam (Fullscreen)' });
    if (!await page.evaluate(() => !!document.fullscreenElement)) await returnButton.click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    await page.getByText('First fixture option', { exact: true }).click();
    await page.waitForTimeout(4200);
    await page.evaluate(() => document.exitFullscreen());
    await page.getByText('Malpractice Warnings: 1').waitFor();
    await returnButton.click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    await page.waitForTimeout(4200);
    await page.evaluate(() => document.exitFullscreen());
    await page.getByText('Your Exam Has Been Paused').waitFor();
    await page.waitForTimeout(500);
    assert.equal(liveStatus, 'paused');
    liveStatus = 'writing';
    await page.getByRole('button', { name: 'Check Resume Status' }).click();
    await returnButton.click();
    await page.waitForFunction(() => !!document.fullscreenElement);
    canReceive = true;
    liveStatus = 'force_submit';
    await page.waitForURL('**/exams');
    await page.getByRole('button', { name: 'View Responses' }).first().waitFor();
    assert.equal(submittedBodies.at(-1).answers[0].answerRaw, 'A');
    assert.deepEqual(errors, []);
    console.log('PASS Chrome fullscreen exit, warning, pause, resume, force submit and receipt');
    return;
  }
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
  await page.waitForTimeout(1800);
  await page.evaluate(() => {
    const original = Date.now;
    Date.now = () => original() + 3600000;
    setTimeout(() => { Date.now = original; }, 1400);
  });
  await page.waitForTimeout(1600);
  await page.locator('.option-card.selected').waitFor();
  assert.equal(JSON.parse(drafts.get('10001').snapshot)[0].selectedAnswer, 'A');
  // Simulate an empty progress store on a replacement machine with the same paper.
  await page.evaluate(async () => {
    const open = indexedDB.open('zedsweven_exam_db');
    const db = await new Promise(resolve => open.onsuccess = () => resolve(open.result));
    const tx = db.transaction('kv_store', 'readwrite');
    tx.objectStore('kv_store').delete('student/fixture/10001/exam_progress_attempt-10001');
    await new Promise(resolve => tx.oncomplete = resolve);
    db.close();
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

  await logout();
  await signIn('20002');
  assert.equal(await page.getByText(/Answers saved on this browser/).count(), 0);
  await page.goto(url + '/test-player/exam_fixture-exam');
  await page.getByText(/This paper is not available/).waitFor();
  await page.getByRole('button', { name: 'Back to exams' }).click();
  await logout();
  await signIn('10001');
  await page.getByText(/Answers saved on this browser/).first().waitFor();
  // Keep automatic retries offline until the manual click starts.
  await page.exposeFunction('allowFixtureUpload', () => { canReceive = true; });
  const retry = page.getByRole('button', { name: 'Retry upload' });
  await retry.evaluate(button => button.addEventListener('click', () => window.allowFixtureUpload(), { capture: true, once: true }));
  await retry.click();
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
  assert.deepEqual(errors, []);
  console.log('PASS deadline submits while offline and reconnect uploads the saved answer');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
