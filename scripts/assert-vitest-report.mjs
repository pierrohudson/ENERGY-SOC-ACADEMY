import { readFile } from 'node:fs/promises'

const reportPath = process.argv[2]
if (!reportPath) {
  throw new Error('Provide the path to the Vitest JSON report.')
}

const report = JSON.parse(await readFile(reportPath, 'utf8'))
if (!Array.isArray(report.testResults)) {
  throw new Error('Vitest report does not contain testResults.')
}

const assertions = report.testResults.flatMap((suite) => suite.assertionResults ?? [])
const totalTests = report.numTotalTests ?? assertions.length
const skippedTests = (report.numPendingTests ?? 0)
  + (report.numTodoTests ?? 0)
  + assertions.filter((test) => test.status === 'pending' || test.status === 'todo').length
const nonPassing = assertions.filter((test) => test.status !== 'passed')

if (totalTests === 0) {
  throw new Error('Vitest report contains no tests.')
}
if (report.numFailedTests !== 0 || skippedTests !== 0 || nonPassing.length !== 0) {
  console.error(
    `Emulator test report invalid: ${totalTests} total, ${report.numFailedTests} failed, ${skippedTests} skipped/todo.`,
  )
  process.exitCode = 1
} else {
  console.log(`Emulator test report verified: ${totalTests} tests passed; none failed or skipped.`)
}
