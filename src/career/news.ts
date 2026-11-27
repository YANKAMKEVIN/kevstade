import type { CareerState, NewsItem } from './types';

export function addNews(st: CareerState, title: string, body: string, tone: NewsItem['tone'] = 'info', offer?: NewsItem['offer']): NewsItem {
  const n: NewsItem = { id: st.nextNewsId++, season: st.season, week: st.eventIndex, title, body, tone, read: false };
  if (offer) n.offer = offer;
  st.news.unshift(n);
  // On garde la boîte de réception légère pour la sauvegarde.
  if (st.news.length > 60) st.news.length = 60;
  return n;
}

export const unreadCount = (st: CareerState): number => st.news.filter((n) => !n.read).length;
