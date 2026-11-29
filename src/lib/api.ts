export function getStoredKeys() {
  return {
    geminiKey: localStorage.getItem('byok_gemini_key') || '',
    sarvamKey: localStorage.getItem('byok_sarvam_key') || '',
    groqKey: localStorage.getItem('byok_groq_key') || '',
    groqModel: localStorage.getItem('byok_groq_model') || 'llama-3.3-70b-versatile',
    colabUrl: localStorage.getItem('byok_colab_url') || '',
    colabSttUrl: localStorage.getItem('byok_colab_stt_url') || '',
    colabModel: localStorage.getItem('byok_colab_model') || 'qwen2.5:7b',
  };
}

export function setStoredKeys(
  geminiKey: string,
  sarvamKey: string,
  colabUrl = '',
  colabModel = 'qwen2.5:7b',
  colabSttUrl = '',
  groqKey = '',
  groqModel = 'llama-3.3-70b-versatile'
) {
  const setOrRemove = (k: string, v: string) => {
    if (v.trim()) localStorage.setItem(k, v.trim());
    else localStorage.removeItem(k);
  };
  setOrRemove('byok_gemini_key', geminiKey);
  setOrRemove('byok_sarvam_key', sarvamKey);
  setOrRemove('byok_groq_key', groqKey);
  setOrRemove('byok_groq_model', groqModel || 'llama-3.3-70b-versatile');
  setOrRemove('byok_colab_url', colabUrl.replace(/\/+$/, ''));
  setOrRemove('byok_colab_stt_url', colabSttUrl.replace(/\/+$/, ''));
  setOrRemove('byok_colab_model', colabModel || 'qwen2.5:7b');
}

export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const { geminiKey, sarvamKey, groqKey, groqModel, colabUrl, colabSttUrl, colabModel } = getStoredKeys();
  const headers: Record<string, string> = {};
  if (geminiKey) headers['x-gemini-key'] = geminiKey;
  if (sarvamKey) headers['x-sarvam-key'] = sarvamKey;
  if (groqKey) headers['x-groq-key'] = groqKey;
  if (groqModel) headers['x-groq-model'] = groqModel;
  if (colabUrl) headers['x-colab-url'] = colabUrl;
  if (colabSttUrl) headers['x-colab-stt-url'] = colabSttUrl;
  if (colabModel) headers['x-colab-model'] = colabModel;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const init: RequestInit =
    body === undefined
      ? { method: method || 'GET', headers }
      : {
          method: method || 'POST',
          headers,
          body: JSON.stringify(body),
        };
  const res = await fetch('/api/' + path, init);
  const data = await res.json();
  if (!res.ok) throw Error(data.error || 'Request failed');
  return data;
}
