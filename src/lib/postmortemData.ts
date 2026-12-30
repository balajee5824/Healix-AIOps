import { KnowledgeArticle } from '../types';
import {
  auth,
  db,
  collection,
  doc,
  setDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  cleanFirestoreData,
} from './firebase';
import { handleFirestoreError, OperationType } from './overviewData';
import { scopedDocId } from './firestoreSeed';

export interface PostmortemActionItem {
  id: string;
  tenantId?: string;
  articleId: string;
  sourceIncidentId?: string;
  text: string;
  ownerId: string;
  ownerName: string;
  dueDate: string; // YYYY-MM-DD
  completed: boolean;
  createdAt: string;
}

export const POSTMORTEM_UPDATED_EVENT = 'healix:postmortems-updated';

const ARTICLES_KEY_PREFIX = 'healix_knowledge_articles_v1_';
const ACTIONS_KEY_PREFIX = 'healix_postmortem_actions_v1_';

const articlesMemoryCache = new Map<string, KnowledgeArticle[]>();
const actionsMemoryCache = new Map<string, PostmortemActionItem[]>();

export function setArticlesMemoryCache(tenantId: string, articles: KnowledgeArticle[]): void {
  articlesMemoryCache.set(tenantId, articles);
}

export function loadPersistedArticles(tenantId: string): KnowledgeArticle[] | null {
  const mem = articlesMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${ARTICLES_KEY_PREFIX}${tenantId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function savePersistedArticles(tenantId: string, articles: KnowledgeArticle[]): void {
  articlesMemoryCache.set(tenantId, articles);
  if (typeof window === 'undefined') return;
  try {
    if (!auth?.currentUser) {
      window.localStorage.setItem(`${ARTICLES_KEY_PREFIX}${tenantId}`, JSON.stringify(articles));
    }
    window.dispatchEvent(new CustomEvent(POSTMORTEM_UPDATED_EVENT, { detail: { tenantId, count: articles.length } }));
  } catch {
    // ignore
  }
}

export function upsertPostmortemArticle(tenantId: string, article: KnowledgeArticle, seedBase: KnowledgeArticle[]): KnowledgeArticle[] {
  const existing = loadPersistedArticles(tenantId) || (auth?.currentUser ? [] : seedBase);
  const idx = existing.findIndex((a) => a.id === article.id || (article.sourceIncidentId && a.sourceIncidentId === article.sourceIncidentId && a.type === 'postmortem'));
  const normalized: KnowledgeArticle = { ...article, tenantId: article.tenantId || tenantId };
  const next = idx >= 0 ? existing.map((a, i) => (i === idx ? normalized : a)) : [normalized, ...existing];
  savePersistedArticles(tenantId, next);
  if (auth?.currentUser) {
    const docId = scopedDocId(tenantId, normalized.id);
    setDoc(doc(db, 'knowledge_articles', docId), cleanFirestoreData(normalized), { merge: true }).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `knowledge_articles/${docId}`)
    );
  }
  return next;
}

export function getPostmortemForIncident(tenantId: string, incidentId: string): KnowledgeArticle | undefined {
  const list = loadPersistedArticles(tenantId);
  if (!list) return undefined;
  return list.find((a) => a.type === 'postmortem' && a.sourceIncidentId === incidentId);
}

export function loadPostmortemActions(tenantId: string): PostmortemActionItem[] {
  const mem = actionsMemoryCache.get(tenantId);
  if (mem) return [...mem];
  if (auth?.currentUser || typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${ACTIONS_KEY_PREFIX}${tenantId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

export function subscribePostmortemActions(
  tenantId: string,
  onUpdate: (items: PostmortemActionItem[]) => void
): () => void {
  if (!auth?.currentUser || !db || !tenantId) {
    onUpdate(loadPostmortemActions(tenantId));
    return () => {};
  }

  const q = query(
    collection(db, 'postmortem_actions'),
    where('tenantId', '==', tenantId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as PostmortemActionItem)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      actionsMemoryCache.set(tenantId, list);
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'postmortem_actions')
  );
}

export async function savePostmortemActionToDb(
  tenantId: string,
  item: PostmortemActionItem
): Promise<void> {
  const payload: PostmortemActionItem = {
    ...item,
    id: item.id,
    tenantId: item.tenantId || tenantId,
  };
  const existing = loadPostmortemActions(tenantId);
  const idx = existing.findIndex((i) => i.id === payload.id);
  const next = idx >= 0 ? existing.map((i) => (i.id === payload.id ? payload : i)) : [payload, ...existing];
  savePostmortemActions(tenantId, next);

  if (!auth?.currentUser || !db) return;
  const docId = scopedDocId(tenantId, payload.id);
  try {
    await setDoc(doc(db, 'postmortem_actions', docId), cleanFirestoreData(payload), { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `postmortem_actions/${docId}`);
  }
}

export async function deletePostmortemActionFromDb(
  tenantId: string,
  actionId: string
): Promise<void> {
  const next = loadPostmortemActions(tenantId).filter((i) => i.id !== actionId);
  savePostmortemActions(tenantId, next);
  if (!auth?.currentUser || !db) return;
  const docId = scopedDocId(tenantId, actionId);
  try {
    await deleteDoc(doc(db, 'postmortem_actions', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `postmortem_actions/${docId}`);
  }
}

export function savePostmortemActions(tenantId: string, items: PostmortemActionItem[]): void {
  actionsMemoryCache.set(tenantId, items);
  if (typeof window === 'undefined') return;
  try {
    if (!auth?.currentUser) {
      window.localStorage.setItem(`${ACTIONS_KEY_PREFIX}${tenantId}`, JSON.stringify(items));
    }
    window.dispatchEvent(new CustomEvent(POSTMORTEM_UPDATED_EVENT, { detail: { tenantId, actionsCount: items.length } }));
  } catch {
    // ignore
  }
}

export function addPostmortemAction(
  tenantId: string,
  item: Omit<PostmortemActionItem, 'id' | 'createdAt' | 'completed'>
): PostmortemActionItem[] {
  const created: PostmortemActionItem = {
    ...item,
    tenantId,
    id: `pma-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    completed: false,
    createdAt: new Date().toISOString(),
  };
  const next = [created, ...loadPostmortemActions(tenantId)];
  savePostmortemActions(tenantId, next);
  if (auth?.currentUser && db) {
    const docId = scopedDocId(tenantId, created.id);
    setDoc(doc(db, 'postmortem_actions', docId), cleanFirestoreData(created), { merge: true }).catch((err) =>
      handleFirestoreError(err, OperationType.WRITE, `postmortem_actions/${docId}`)
    );
  }
  return next;
}
