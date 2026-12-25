/** 檢查程式共用的輸出格式。有任何問題就列出來，並讓指令以失敗結束。 */
export function report(name: string, problems: string[], summary: string) {
  if (problems.length === 0) {
    console.log(`✓ ${name}：${summary}`);
    return;
  }
  console.error(`✗ ${name}：發現 ${problems.length} 個問題`);
  for (const problem of problems) console.error(`  • ${problem}`);
  process.exitCode = 1;
}
