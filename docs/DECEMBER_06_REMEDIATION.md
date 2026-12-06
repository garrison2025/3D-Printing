# December 6 release remediation
Baseline: 2b5e51d2fe62b15fbd1be1bdc04694eea3af5c5f. Production run 46809996071 reported an XLSX 503 and Best Practices 73; performance, accessibility and SEO were 100 in that lab run. Root cause not established.
- Workbook: bounded transport retry, byte-identical generated module fallback, explicit download headers, input snapshot, fresh binary acceptance. A persistent direct-download fault still fails HTTP and browser gates; do not call it fixed until production evidence passes.
- Lighthouse: record weighted failing Best Practices audit IDs in CI summary, keep existing thresholds.
- Schedule: monthly live audit, no new runtime services.
- Current 13 canonical URLs and 131 research terms unchanged. Actual search ranking, Cloudflare redirects, mailbox delivery, ad fill and AI citations remain external verification gates.
- This commit is a remediation, not completion of the full 26-item expansion.
