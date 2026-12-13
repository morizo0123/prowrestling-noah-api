import { db } from '../client';
import { titles, wrestlers, titleReigns, reignHolders } from '../schema';
import titlesData from './titles.json' with { type: 'json' };
import wrestlersData from './wrestlers.json' with { type: 'json' };
import reignsData from './reigns.json' with { type: 'json' };

async function main() {
  console.log('🌱 シード開始...');

  // 子 → 親の順で消す
  await db.delete(reignHolders);
  await db.delete(titleReigns);
  await db.delete(wrestlers);
  await db.delete(titles);

  // 親を入れて、id と slug を受け取る
  const insertedTitles = await db
    .insert(titles)
    .values(titlesData as (typeof titles.$inferInsert)[])
    .returning({ id: titles.id, slug: titles.slug });

  const insertedWrestlers = await db
    .insert(wrestlers)
    .values(wrestlersData)
    .returning({ id: wrestlers.id, slug: wrestlers.slug });

  const titleIdBySlug = new Map(insertedTitles.map((t) => [t.slug, t.id]));
  const wrestlerIdBySlug = new Map(
    insertedWrestlers.map((w) => [w.slug, w.id])
  );

  for (const r of reignsData) {
    // ① どのベルトか
    const titleId = titleIdBySlug.get(r.title);
    if (titleId === undefined) throw new Error(`title not found: ${r.title}`);

    // ② 在位を入れて、id を受け取る
    const [reign] = await db
      .insert(titleReigns)
      .values({
        titleId,
        number: r.number,
        wonAt: r.wonAt,
        lostAt: r.lostAt,
        endReason:
          r.endReason as (typeof titleReigns.$inferInsert)['endReason'],
        defenses: r.defenses
      })
      .returning({ id: titleReigns.id });

    // ③ 王者を入れる(シングルは1行、タッグは2行)
    const holders = r.holders.map((slug) => {
      const wrestlerId = wrestlerIdBySlug.get(slug);
      if (wrestlerId === undefined)
        throw new Error(`wrestler not found: ${slug}`);
      return { reignId: reign.id, wrestlerId };
    });

    await db.insert(reignHolders).values(holders);
  }

  console.log('✅ シード完了');
}

main().catch((err) => {
  console.error('❌ シード失敗:', err);
  process.exitCode = 1;
});
