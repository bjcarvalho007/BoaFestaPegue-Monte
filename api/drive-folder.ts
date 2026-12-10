/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const FOLDER_ID_REGEX = /^[a-zA-Z0-9_-]{10,80}$/;
const NON_IMAGE_EXT_REGEX =
  /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|tar|gz|txt|csv|json|xml|html?|mp4|mov|avi|mkv|mp3|wav)$/i;

export interface DriveFolderImage {
  id: string;
  url: string;
  name?: string;
}

export interface DriveFolderResult {
  ok: boolean;
  folderId?: string;
  images: DriveFolderImage[];
  error?: string;
}

export function extractFolderIdFromInput(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (FOLDER_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host !== 'drive.google.com' && host !== 'docs.google.com') {
      return null;
    }

    const folderMatch = parsed.pathname.match(
      /\/(?:drive\/(?:u\/\d+\/)?)?folders\/([a-zA-Z0-9_-]{10,80})/
    );
    if (folderMatch?.[1]) {
      return folderMatch[1];
    }

    const idParam = parsed.searchParams.get('id');
    if (idParam && FOLDER_ID_REGEX.test(idParam)) {
      return idParam;
    }
  } catch {
    return null;
  }

  return null;
}

function parseEmbeddedFolderHtml(html: string): DriveFolderImage[] {
  const results: DriveFolderImage[] = [];
  const seen = new Set<string>();

  const entryBlocks = html.split(/<div[^>]+class="[^"]*flip-entry[^"]*"[^>]*>/i).slice(1);

  for (const block of entryBlocks) {
    const chunk = block.slice(0, 2500);
    if (chunk.includes('/drive/folders/')) {
      continue;
    }

    const fileHrefMatch = chunk.match(/https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,80})/);
    const entryIdMatch = chunk.match(/\bid="entry-([a-zA-Z0-9_-]{10,80})"/);
    const fileId = fileHrefMatch?.[1] || entryIdMatch?.[1];
    if (!fileId || seen.has(fileId)) {
      continue;
    }

    const titleMatch = chunk.match(/class="[^"]*flip-entry-title[^"]*"[^>]*>(?:<a[^>]*>)?([^<]+)/i);
    const name = titleMatch?.[1]?.trim();
    if (name && NON_IMAGE_EXT_REGEX.test(name)) {
      continue;
    }

    seen.add(fileId);
    results.push({
      id: fileId,
      url: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
      ...(name ? { name } : {}),
    });

    if (results.length >= 30) {
      return results;
    }
  }

  if (results.length === 0) {
    const fallbackMatches = html.matchAll(/https:\/\/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{15,80})/g);
    for (const match of fallbackMatches) {
      const fileId = match[1];
      if (!fileId || seen.has(fileId)) continue;
      seen.add(fileId);
      results.push({
        id: fileId,
        url: `https://drive.google.com/thumbnail?id=${fileId}&sz=w1200`,
      });
      if (results.length >= 30) break;
    }
  }

  return results;
}

async function fetchHtmlWithTimeout(url: string, timeoutMs = 6000): Promise<{ status: number; finalUrl: string; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
      },
    });
    const text = await response.text();
    return { status: response.status, finalUrl: response.url, text };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDriveFolderImages(rawFolderInput: string): Promise<DriveFolderResult> {
  const folderId = extractFolderIdFromInput(rawFolderInput);
  if (!folderId || !FOLDER_ID_REGEX.test(folderId)) {
    return {
      ok: false,
      images: [],
      error: 'Link de pasta do Google Drive inválido. Cole o link completo da pasta (ex: https://drive.google.com/drive/folders/...).',
    };
  }

  const embeddedUrl = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}#list`;

  try {
    const { status, finalUrl, text } = await fetchHtmlWithTimeout(embeddedUrl);

    if (
      finalUrl.includes('accounts.google.com') ||
      text.includes('accounts.google.com/ServiceLogin') ||
      status === 401 ||
      status === 403
    ) {
      return {
        ok: false,
        folderId,
        images: [],
        error:
          'Esta pasta do Google Drive está privada. No Drive, clique em Compartilhar na pasta e mude o Acesso geral para "Qualquer pessoa com o link".',
      };
    }

    if (status >= 400) {
      return {
        ok: false,
        folderId,
        images: [],
        error: 'Não foi possível acessar esta pasta no Google Drive. Verifique se o link está correto e público.',
      };
    }

    const images = parseEmbeddedFolderHtml(text);
    if (images.length === 0) {
      return {
        ok: false,
        folderId,
        images: [],
        error:
          'Nenhuma foto encontrada nesta pasta (ou ela ainda não está compartilhada como "Qualquer pessoa com o link").',
      };
    }

    return {
      ok: true,
      folderId,
      images,
    };
  } catch {
    return {
      ok: false,
      folderId,
      images: [],
      error: 'Tempo esgotado ou falha ao consultar a pasta do Google Drive. Tente novamente.',
    };
  }
}

interface ServerlessRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ServerlessResponse {
  status: (code: number) => ServerlessResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ ok: false, images: [], error: 'Method not allowed' });
    return;
  }

  const rawParam = req.query?.folder || req.query?.url || req.query?.folderId;
  const folderInput = Array.isArray(rawParam) ? rawParam[0] || '' : rawParam || '';

  const result = await fetchDriveFolderImages(folderInput);
  res.setHeader('Cache-Control', 'public, max-age=120, s-maxage=300');
  res.status(result.ok ? 200 : 400).json(result);
}
