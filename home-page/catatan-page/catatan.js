const editorForm = document.getElementById('noteForm');
const editor = document.getElementById('noteContent');
const saveButton = document.getElementById('noteSave');
const reloadButton = document.getElementById('noteReload');
const statusText = document.getElementById('noteStatus');

const client = getSupabase();
const table = 'catatan_bersama';
const noteId = 1;
let savedContent = '';
let revision = null;
let busy = false;

function setStatus(message, state = 'neutral') {
  statusText.textContent = message;
  statusText.dataset.state = state;
}

function updateControls() {
  editor.readOnly = revision === null || busy;
  saveButton.disabled = revision === null || busy || editor.value === savedContent;
  reloadButton.disabled = busy;
}

async function loadNote() {
  busy = true;
  reloadButton.hidden = true;
  updateControls();
  setStatus('Memuat catatan...', 'busy');

  try {
    const { data, error } = await client.from(table)
      .select('isi, revisi')
      .eq('id', noteId)
      .single();
    if (error) throw error;

    savedContent = data.isi;
    revision = data.revisi;
    editor.value = savedContent;
    setStatus('Belum ada perubahan.');
  } catch (error) {
    reloadButton.hidden = false;
    const missingTable = error?.code === 'PGRST205' || error?.code === '42P01';
    setStatus(
      missingTable ? 'Tabel Catatan Bersama belum tersedia di Supabase.' : 'Catatan gagal dimuat. Coba muat ulang.',
      'error'
    );
  } finally {
    busy = false;
    updateControls();
  }
}

editor.addEventListener('input', () => {
  updateControls();
  if (!reloadButton.hidden) return;

  if (editor.value === savedContent) {
    setStatus('Belum ada perubahan.');
  } else {
    setStatus('Perubahan belum disimpan.', 'dirty');
  }
});

editorForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (saveButton.disabled) return;

  const content = editor.value;
  busy = true;
  updateControls();
  setStatus('Menyimpan catatan...', 'busy');

  try {
    const { data, error } = await client.from(table)
      .update({ isi: content })
      .eq('id', noteId)
      .eq('revisi', revision)
      .select('revisi')
      .maybeSingle();
    if (error) throw error;

    if (!data) {
      reloadButton.hidden = false;
      setStatus('Catatan sudah diubah di perangkat lain. Salin tulisanmu sebelum memuat ulang.', 'error');
      return;
    }

    savedContent = content;
    revision = data.revisi;
    reloadButton.hidden = true;
    setStatus('Catatan tersimpan.', 'saved');
  } catch {
    setStatus('Gagal menyimpan. Tulisanmu masih ada di sini. Coba simpan lagi.', 'error');
  } finally {
    busy = false;
    updateControls();
  }
});

reloadButton.addEventListener('click', () => {
  if (busy) return;
  if (editor.value === savedContent || window.confirm('Buang perubahan yang belum disimpan?')) {
    loadNote();
  }
});

window.addEventListener('beforeunload', (event) => {
  if (editor.value === savedContent) return;
  event.preventDefault();
  event.returnValue = '';
});

if (client) {
  loadNote();
} else {
  updateControls();
  setStatus('Supabase tidak dapat dihubungi. Muat ulang halaman untuk mencoba lagi.', 'error');
}
