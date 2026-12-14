import { onRequest as articlesApi } from '../../api/articles.js';
export function onRequest(context) { return articlesApi(context); }
