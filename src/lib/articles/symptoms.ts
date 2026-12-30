import { symptoms, type Symptom } from '../../config/symptoms.ts';
import { articleRoute, symptomRoute } from '../url.ts';
import type { Article } from './schema.ts';

interface WithSymptoms {
  data: Pick<Article, 'slug' | 'symptoms'>;
}

export interface SymptomGroup<Item> {
  symptom: Symptom;
  articles: Item[];
  /** 只有一篇文章時直接連到那一篇；兩篇以上連到症狀頁 */
  route: string;
  /** 是否需要產生症狀頁 */
  hasPage: boolean;
}

/**
 * 依症狀整理文章，順序與 src/config/symptoms.ts 相同，沒有文章的症狀不會出現。
 *
 * 這裡不判斷文章能不能公開，傳入的必須是 getArticles() 的結果。
 * 首頁、症狀頁、Sitemap 與 check:dist 都使用這個函式，連結才會一致。
 */
export function groupBySymptom<Item extends WithSymptoms>(
  articles: readonly Item[],
): SymptomGroup<Item>[] {
  return symptoms.flatMap((symptom) => {
    // 症狀在文章裡排得越前面越相關；順位相同時維持原本的順序
    const rank = ({ data }: Item) => data.symptoms.indexOf(symptom.id);
    const matched = articles
      .filter((article) => rank(article) >= 0)
      .sort((a, b) => rank(a) - rank(b));

    const [first] = matched;
    if (!first) return [];
    const hasPage = matched.length > 1;
    return [
      {
        symptom,
        articles: matched,
        route: hasPage ? symptomRoute(symptom.id) : articleRoute(first.data.slug),
        hasPage,
      },
    ];
  });
}
