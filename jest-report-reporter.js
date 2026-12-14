
const fs = require('fs');
const path = require('path');

class JestReportReporter {
  onRunComplete(contexts, results) {
    const outputDirectory = path.join(
      process.cwd(),
      'test-results'
    );

    fs.mkdirSync(outputDirectory, { recursive: true });

    const now = new Date();

    const timestamp = [
      now.getFullYear(),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
      String(now.getHours()).padStart(2, '0'),
      String(now.getMinutes()).padStart(2, '0'),
      String(now.getSeconds()).padStart(2, '0'),
    ].join('-');

    const totalDuration = Date.now() - results.startTime;

    const testCases = results.testResults.flatMap((suite) =>
      (suite.assertionResults || []).map((test) => ({
        file: path.relative(process.cwd(), suite.testFilePath),
        name: test.fullName,
        status: test.status,
        duration: test.duration ?? 0,
        errors: test.failureMessages || [],
      }))
    );

    const passed = testCases.filter(
      (test) => test.status === 'passed'
    );

    const failed = testCases.filter(
      (test) => test.status === 'failed'
    );

    const skipped = testCases.filter(
      (test) =>
        test.status === 'pending' ||
        test.status === 'todo'
    );

    const lines = [
      '# CollectorPlus Test Execution Report',
      '',
      `**Execution Date:** ${now.toLocaleString()}`,
      `**Report ID:** ${timestamp}`,
      `**Total Duration:** ${(totalDuration / 1000).toFixed(2)} seconds`,
      '',
      '## Test Summary',
      '',
      '| Metric | Result |',
      '|---|---:|',
      `| Total Tests | ${testCases.length} |`,
      `| Passed | ${passed.length} |`,
      `| Failed | ${failed.length} |`,
      `| Skipped / Pending | ${skipped.length} |`,
      `| Test Suites | ${results.numTotalTestSuites} |`,
      `| Failed Suites | ${results.numFailedTestSuites} |`,
      '',
      '## Individual Test Results',
      '',
      '| Test Case | Result | Duration |',
      '|---|---|---:|',
    ];

    for (const test of testCases) {
      const status =
        test.status === 'passed'
          ? 'PASS'
          : test.status === 'failed'
            ? 'FAIL'
            : 'SKIPPED';

      lines.push(
        `| ${test.name.replace(/\|/g, '\\|')} | ${status} | ${test.duration} ms |`
      );
    }

    lines.push('', '## Failed Tests', '');

    if (failed.length === 0) {
      lines.push('No failed tests.');
    } else {
      failed.forEach((test) => {
        lines.push(
          `### ${test.name}`,
          '',
          `**File:** ${test.file}`,
          '',
          '**Error:**',
          '',
          '```text',
          ...test.errors,
          '```',
          ''
        );
      });
    }

    lines.push('', '## Test Suite Files', '');

    for (const suite of results.testResults) {
      const status = suite.numFailingTests > 0
        ? 'FAIL'
        : suite.numPassingTests > 0
          ? 'PASS'
          : 'NO TESTS';

      lines.push(`- ${status}: ${path.relative(process.cwd(), suite.testFilePath)}`);
    }

    lines.push('');

    const reportPath = path.join(
      outputDirectory,
      `test-report-${timestamp}.md`
    );

    fs.writeFileSync(reportPath, lines.join('\n'), 'utf8');

    const jsonPath = path.join(
      outputDirectory,
      `test-report-${timestamp}.json`
    );

    fs.writeFileSync(
      jsonPath,
      JSON.stringify(
        {
          executionDate: now.toISOString(),
          durationMs: totalDuration,
          summary: {
            total: testCases.length,
            passed: passed.length,
            failed: failed.length,
            skipped: skipped.length,
            totalSuites: results.numTotalTestSuites,
            failedSuites: results.numFailedTestSuites,
          },
          tests: testCases,
        },
        null,
        2
      ),
      'utf8'
    );

    console.log(`\nTest report generated: ${reportPath}`);
    console.log(`JSON report generated: ${jsonPath}`);
  }
}

module.exports = JestReportReporter;
