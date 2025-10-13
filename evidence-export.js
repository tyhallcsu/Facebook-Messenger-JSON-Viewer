// === Evidence Export / Print Helpers ===

(function () {
  const $ = (sel) => document.querySelector(sel);

  // Add print-body class to main container to provide spacing for header/footer at print
  const container = document.querySelector('.container');
  if (container) container.classList.add('print-body');

  const threadEl = $('#threadName');
  const phThread = $('#phThread');
  const phDate = $('#phDate');
  const phHash = $('#phHash');
  const phTz = $('#phTz');

  // Keep header info up to date
  function updateHeader() {
    if (phThread && threadEl) phThread.textContent = threadEl.textContent || 'unknown';
    if (phDate) phDate.textContent = new Date().toLocaleString();
    if (phTz) phTz.textContent = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
  }
  updateHeader();

  // Watch for thread name changes
  if (threadEl) {
    const mo = new MutationObserver(updateHeader);
    mo.observe(threadEl, { childList: true, characterData: true, subtree: true });
  }

  // Compute SHA-256 of the uploaded JSON file (if any)
  async function sha256Hex(buf) {
    const hash = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  async function computeAndShowHashFromFile(file) {
    try {
      const buf = await file.arrayBuffer();
      const hex = await sha256Hex(buf);
      if (phHash) phHash.textContent = hex;
    } catch (e) {
      console.warn('Hashing failed:', e);
    }
  }

  // Hook the existing file input (do not interfere with original handlers)
  const fileInput = document.getElementById('fileInput');
  if (fileInput) {
    fileInput.addEventListener('change', (e) => {
      const f = e.target.files?.[0];
      if (f) computeAndShowHashFromFile(f);
      updateHeader();
    });
  }

  // "Evidence mode" toggle
  const cbEvidence = document.getElementById('cbEvidenceMode');
  if (cbEvidence) {
    cbEvidence.addEventListener('change', () => {
      if (cbEvidence.checked) {
        document.documentElement.classList.remove('evidence-off');
      } else {
        document.documentElement.classList.add('evidence-off');
      }
    });
  }

  // Print (recommended – preserves selectable text)
  const btnPrint = document.getElementById('btnPrint');
  if (btnPrint) {
    btnPrint.addEventListener('click', () => {
      updateHeader();
      window.print();
    });
  }

  // Alternate PDF export using html2pdf (image-based, fallback)
  function insertTempPageBreaks() {
    // Prefer natural splits at .day-divider; if absent, every ~40 messages.
    const breaks = [];
    const dividers = Array.from(document.querySelectorAll('.day-divider'));
    if (dividers.length) {
      dividers.forEach((el) => {
        const br = document.createElement('div');
        br.className = 'html2pdf__page-break';
        el.parentNode.insertBefore(br, el.nextSibling);
        breaks.push(br);
      });
    } else {
      const msgs = Array.from(document.querySelectorAll('.message'));
      for (let i = 40; i < msgs.length; i += 40) {
        const br = document.createElement('div');
        br.className = 'html2pdf__page-break';
        msgs[i].parentNode.insertBefore(br, msgs[i]);
        breaks.push(br);
      }
    }
    return () => breaks.forEach(b => b.remove());
  }

  async function ensureHtml2Pdf() {
    if (window.html2pdf) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  const btnExportPDF = document.getElementById('btnExportPDF');
  if (btnExportPDF) {
    btnExportPDF.addEventListener('click', async () => {
      try {
        updateHeader();
        await ensureHtml2Pdf();
        const area = document.querySelector('.chat-container') || document.body;
        // Ensure layout has applied export overrides
        await new Promise(requestAnimationFrame);
        const w = Math.max(area.scrollWidth, document.documentElement.scrollWidth, document.body.scrollWidth);
        const h = Math.max(area.scrollHeight, document.documentElement.scrollHeight, document.body.scrollHeight);
        const title = (phThread?.textContent || 'Messenger_Conversation').replace(/[^\w\-]+/g, '_');
        const stamp = new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);

        const opt = {
          pagebreak: { mode: ['css', 'legacy', 'avoid-all'] },
          margin: [20, 20, 20, 20],
          filename: `${title}_${stamp}.pdf`,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: { scale: 2, letterRendering: true, useCORS: true, scrollX: 0, scrollY: 0, windowWidth: w, windowHeight: h },
          jsPDF: { unit: 'pt', format: 'letter', orientation: 'portrait' }
        };
        document.documentElement.classList.add('exporting');
        const cleanup = insertTempPageBreaks();
        try {
          window.html2pdf().set(opt).from(area).save();
        } finally {
          // Cleanup markers (html2pdf clones the DOM, so removing afterwards is fine)
          cleanup();
          document.documentElement.classList.remove('exporting');
        }
      } catch (err) {
        alert('Could not export with html2pdf. Use the regular Print / Save as PDF instead.');
        console.error(err);
      }
    });
  }
})();
