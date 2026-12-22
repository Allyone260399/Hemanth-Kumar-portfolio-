Third-party libraries, loaded only when needed (a statement download or an import):

- `xlsx.mini.min.js`: SheetJS Community Edition 0.18.5 (Apache-2.0), writes the Excel (.xlsx) statement
- `jspdf.umd.min.js`: jsPDF 2.5.2 (MIT), writes the PDF statement
- `jspdf.plugin.autotable.min.js`: jsPDF-AutoTable 3.8.4 (MIT), tables in the PDF
- `pdf.min.js`, `pdf.worker.min.js`: pdf.js 3.11.174 legacy build (Apache-2.0), reads credit report PDFs for import. The worker script is loaded on the page itself, so no web worker is needed
- SheetJS (above) also reads Excel and CSV files for import

Copied unchanged from the npm packages; licenses alongside.
