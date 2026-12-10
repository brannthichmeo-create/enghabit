import { createHash, randomInt } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import bcrypt from 'bcryptjs';
import {
  ActivityType,
  CoinReason,
  GoalPeriod,
  GoalType,
  GroupMemberRole,
  HabitFrequency,
  NotificationType,
  PrismaClient,
  StudyMode,
  UserRole,
  UserStatus,
  type Prisma,
} from '@prisma/client';
import {
  DAILY_CHECKIN_REWARD,
  DAILY_MISSIONS,
  RATING_QUALITY,
  ReviewRating,
  addDays,
  applyAnswerCounters,
  checkInDedupeKey,
  initialSrsState,
  missionDedupeKey,
  qualityForMultipleChoice,
  reviewCard,
  shopItemDedupeKey,
  toLocalDate,
  LoginFailReason,
  type ReviewQuality,
  type SrsState,
} from '@enghabit/shared';
import { recomputeStreak } from '../src/modules/activity-logs/activity-log.service.js';
import {
  DEMO_GROUP,
  DEMO_MORE_USER_SETS,
  DEMO_POSTS,
  DEMO_REPORTS,
  DEMO_SYSTEM_SETS,
  DEMO_USER_SETS,
  DEMO_USERS,
  type DemoSetSeed,
} from './seed-data/demo.js';

/**
 * Dữ liệu demo cho mọi màn — IDEMPOTENT.
 *
 *   pnpm --filter @enghabit/be db:seed-demo    # chỉ phần này
 *   pnpm db:seed                               # seed đầy đủ cũng gọi phần này
 *
 * Thêm 10 người học, 5 bộ "Hệ thống", 40 bộ do người học tạo (hai đợt), bài cộng đồng, một nhóm
 * lớp, báo cáo vi phạm, rồi giả lập ~60 ngày học cho MỌI tài khoản người học đang hoạt
 * động.
 *
 * Lịch sử học đi đúng đường của app thật, chỉ khác là chạy trong một lần: mỗi lượt trả
 * lời qua `reviewCard` của shared/srs, thẻ mới ghi `VOCAB_LEARNED`, thẻ đã có lịch ghi
 * `FLASHCARD_REVIEWED`, mỗi ngày một `QUIZ_COMPLETED` với khoá `SESSION:`, rồi streak tính
 * lại bằng chính `recomputeStreak` của backend. Nhờ vậy cấp độ, bảng xếp hạng, thống kê,
 * thẻ tới hạn/quá hạn/yếu đều khớp nhau.
 *
 * Chỉ học trên thẻ của các bộ demo, nên không đụng tiến độ đã có của bộ cũ. Người đã có
 * tiến độ trên thẻ demo thì bỏ qua — chạy lại không nhân đôi lịch sử.
 */

const PASSWORD = 'A1234567';
const TIMEZONE = 'Asia/Ho_Chi_Minh';
const PUBLIC_ID_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SIMULATED_DAYS = 60;
/** Tài khoản minh hoạ trạng thái "người mới" — giữ trống, không giả lập lịch sử học. */
const EMPTY_STATE_ACCOUNTS = new Set(['newbie@enghabit.com']);

export async function seedDemo(prisma: PrismaClient): Promise<void> {
  const admin = await prisma.user.findFirst({ where: { role: UserRole.ADMIN }, orderBy: { id: 'asc' } });
  if (!admin) throw new Error('seed-demo: chưa có tài khoản quản trị — chạy pnpm db:seed trước');

  const people = await ensureUsers(prisma);
  const idOf = async (email: string): Promise<number> => {
    const cached = people.get(email);
    if (cached !== undefined) return cached;
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (!user) throw new Error(`seed-demo: thiếu tài khoản ${email}`);
    people.set(email, user.id);
    return user.id;
  };

  const sets = new Map<string, SetInfo>();
  for (const seed of [...DEMO_SYSTEM_SETS, ...DEMO_USER_SETS]) {
    const ownerId = seed.owner ? await idOf(seed.owner) : null;
    sets.set(seed.name, await ensureSet(prisma, seed, ownerId, admin.id));
  }
  const moreSets = new Map<string, SetInfo>();
  for (const seed of DEMO_MORE_USER_SETS) {
    moreSets.set(seed.name, await ensureSet(prisma, seed, await idOf(seed.owner!), admin.id));
  }
  console.log(
    `  Bộ thẻ demo: ${DEMO_SYSTEM_SETS.length} bộ Hệ thống, ${DEMO_USER_SETS.length + DEMO_MORE_USER_SETS.length} bộ người học`,
  );

  await seedReports(prisma, sets, idOf);
  await seedFriendships(prisma, idOf);
  await seedPosts(prisma, idOf);
  await seedGroup(prisma, sets, idOf);
  await seedHabitsAndGoals(prisma, idOf);
  await seedStudy(prisma, sets);
  await seedExtraStudy(prisma, moreSets);
  await seedShopFrames(prisma, idOf);
  await seedNotifications(prisma, idOf);
}

// ---------------------------------------------------------------------------
// Tài khoản
// ---------------------------------------------------------------------------

async function ensureUsers(prisma: PrismaClient): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  let created = 0;

  for (const [index, seed] of DEMO_USERS.entries()) {
    const existing = await prisma.user.findUnique({ where: { email: seed.email }, select: { id: true } });
    if (existing) {
      result.set(seed.email, existing.id);
      continue;
    }
    const user = await prisma.user.create({
      data: {
        name: seed.name,
        username: seed.email.split('@')[0]!.toLowerCase(),
        email: seed.email,
        passwordHash,
        role: UserRole.USER,
        timezone: TIMEZONE,
        publicId: await uniquePublicId(prisma),
        isDiscoverable: seed.discoverable,
        // Tài khoản lập trước khoảng giả lập để lịch sử học không bắt đầu trước ngày tạo.
        createdAt: daysAgoAt(SIMULATED_DAYS + 5 - index, 9),
        streak: { create: {} },
        notificationSetting: { create: {} },
        reminders: { create: [{ label: 'Buổi tối', timeOfDay: '21:00', daysOfWeek: [1, 2, 3, 4, 5, 6, 7] }] },
      },
    });
    result.set(seed.email, user.id);
    created += 1;
  }
  console.log(`  Người học demo: tạo mới ${created}, đã có ${DEMO_USERS.length - created}`);
  return result;
}

async function uniquePublicId(prisma: PrismaClient): Promise<string> {
  for (;;) {
    let code = '';
    for (let i = 0; i < 8; i += 1) code += PUBLIC_ID_ALPHABET[randomInt(PUBLIC_ID_ALPHABET.length)];
    const taken = await prisma.user.findUnique({ where: { publicId: code }, select: { id: true } });
    if (!taken) return code;
  }
}

// ---------------------------------------------------------------------------
// Bộ thẻ
// ---------------------------------------------------------------------------

async function ensureSet(
  prisma: PrismaClient,
  seed: DemoSetSeed,
  ownerId: number | null,
  adminId: number,
): Promise<{ id: number; ownerId: number | null; visibility: string; cardIds: number[] }> {
  const createdAt = daysAgoAt(seed.daysAgo, 10);
  const topic =
    (await prisma.topic.findFirst({ where: { name: seed.name, ownerId } })) ??
    (await prisma.topic.create({
      data: {
        name: seed.name,
        description: seed.description,
        level: seed.level,
        // Bộ "Hệ thống" luôn công khai, đúng như backend ghi lúc quản trị viên tạo.
        visibility: ownerId === null ? 'PUBLIC' : seed.visibility,
        createdById: ownerId ?? adminId,
        ownerId,
        createdAt,
      },
    }));

  const cardIds: number[] = [];
  for (const [word, phonetic, meaning, example] of seed.cards) {
    const card =
      (await prisma.vocabulary.findFirst({ where: { topicId: topic.id, word }, select: { id: true } })) ??
      (await prisma.vocabulary.create({
        data: { topicId: topic.id, word, phonetic, meaning, example },
        select: { id: true },
      }));
    cardIds.push(card.id);
  }
  return { id: topic.id, ownerId, visibility: topic.visibility, cardIds };
}

async function seedReports(
  prisma: PrismaClient,
  sets: ReadonlyMap<string, { id: number }>,
  idOf: (email: string) => Promise<number>,
): Promise<void> {
  let created = 0;
  for (const report of DEMO_REPORTS) {
    const set = sets.get(report.set);
    if (!set) continue;
    const reporterId = await idOf(report.reporter);
    const exists = await prisma.studySetReport.findFirst({ where: { topicId: set.id, reporterId } });
    if (exists) continue;
    await prisma.studySetReport.create({
      data: {
        topicId: set.id,
        reporterId,
        reason: report.reason,
        pendingKey: `${set.id}:${reporterId}`,
        createdAt: daysAgoAt(2, 15),
      },
    });
    created += 1;
  }
  console.log(`  Báo cáo bộ thẻ đang chờ: thêm ${created}`);
}

// ---------------------------------------------------------------------------
// Bạn bè
// ---------------------------------------------------------------------------

async function seedFriendships(prisma: PrismaClient, idOf: (email: string) => Promise<number>): Promise<void> {
  const emails = DEMO_USERS.map((user) => user.email);
  const pairs: { from: string; to: string; accepted: boolean; daysAgo: number }[] = [];
  // Vòng tròn giữa người học demo, kèm vài đường chéo.
  emails.forEach((email, index) => {
    pairs.push({ from: email, to: emails[(index + 1) % emails.length]!, accepted: true, daysAgo: 40 - index });
    if (index % 3 === 0) {
      pairs.push({ from: email, to: emails[(index + 4) % emails.length]!, accepted: index !== 6, daysAgo: 10 + index });
    }
  });
  // Tài khoản demo chính có bạn mới, và vài lời mời đang chờ hai chiều.
  pairs.push({ from: 'minh.anh@enghabit.com', to: 'user@enghabit.com', accepted: true, daysAgo: 30 });
  pairs.push({ from: 'user@enghabit.com', to: 'phuong.linh@enghabit.com', accepted: true, daysAgo: 25 });
  pairs.push({ from: 'thu.trang@enghabit.com', to: 'user@enghabit.com', accepted: true, daysAgo: 18 });
  pairs.push({ from: 'bao.ngoc@enghabit.com', to: 'user@enghabit.com', accepted: false, daysAgo: 1 });
  pairs.push({ from: 'tuan.kiet@enghabit.com', to: 'user@enghabit.com', accepted: false, daysAgo: 0 });
  pairs.push({ from: 'user@enghabit.com', to: 'quoc.bao@enghabit.com', accepted: false, daysAgo: 2 });
  pairs.push({ from: 'lan.vu@enghabit.com', to: 'my.duyen@enghabit.com', accepted: true, daysAgo: 20 });
  pairs.push({ from: 'nam.do@enghabit.com', to: 'gia.huy@enghabit.com', accepted: true, daysAgo: 15 });

  let created = 0;
  for (const pair of pairs) {
    const requesterId = await idOf(pair.from);
    const addresseeId = await idOf(pair.to);
    const pairKey = `${Math.min(requesterId, addresseeId)}:${Math.max(requesterId, addresseeId)}`;
    const exists = await prisma.friendship.findUnique({ where: { pairKey }, select: { id: true } });
    if (exists) continue;
    const at = daysAgoAt(pair.daysAgo, 20);
    await prisma.friendship.create({
      data: {
        requesterId,
        addresseeId,
        pairKey,
        status: pair.accepted ? 'ACCEPTED' : 'PENDING',
        createdAt: at,
        acceptedAt: pair.accepted ? at : null,
      },
    });
    created += 1;
  }
  console.log(`  Quan hệ bạn bè: thêm ${created}`);
}

// ---------------------------------------------------------------------------
// Cộng đồng và nhóm lớp
// ---------------------------------------------------------------------------

async function seedPosts(prisma: PrismaClient, idOf: (email: string) => Promise<number>): Promise<void> {
  let posts = 0;
  let comments = 0;
  let likes = 0;
  for (const seed of DEMO_POSTS) {
    const exists = await prisma.post.findFirst({ where: { title: seed.title, groupId: null }, select: { id: true } });
    if (exists) continue;
    const createdAt = daysAgoAt(seed.daysAgo, 8 + (seed.title.length % 12));
    const post = await prisma.post.create({
      data: { authorId: await idOf(seed.author), title: seed.title, body: seed.body, createdAt },
    });
    posts += 1;
    for (const [index, comment] of seed.comments.entries()) {
      await prisma.postComment.create({
        data: {
          postId: post.id,
          authorId: await idOf(comment.author),
          body: comment.body,
          createdAt: new Date(createdAt.getTime() + (index + 1) * 47 * 60_000),
        },
      });
      comments += 1;
    }
    const likeRows = await Promise.all(
      seed.likes.map(async (email, index) => ({
        postId: post.id,
        userId: await idOf(email),
        createdAt: new Date(createdAt.getTime() + (index + 1) * 23 * 60_000),
      })),
    );
    likes += (await prisma.postLike.createMany({ data: likeRows, skipDuplicates: true })).count;
  }
  console.log(`  Cộng đồng: thêm ${posts} bài, ${comments} bình luận, ${likes} lượt thích`);
}

async function seedGroup(
  prisma: PrismaClient,
  sets: ReadonlyMap<string, { id: number }>,
  idOf: (email: string) => Promise<number>,
): Promise<void> {
  if (await prisma.group.findFirst({ where: { name: DEMO_GROUP.name }, select: { id: true } })) return;

  const leaderId = await idOf(DEMO_GROUP.leader);
  const group = await prisma.group.create({
    data: {
      code: await uniqueGroupCode(prisma),
      name: DEMO_GROUP.name,
      description: DEMO_GROUP.description,
      visibility: 'PUBLIC',
      requireApproval: true,
      createdById: leaderId,
      createdAt: daysAgoAt(6, 21),
    },
  });
  await prisma.groupMember.create({
    data: { groupId: group.id, userId: leaderId, role: GroupMemberRole.LEADER, joinedAt: daysAgoAt(6, 21) },
  });
  for (const [index, email] of DEMO_GROUP.members.entries()) {
    await prisma.groupMember.create({
      data: { groupId: group.id, userId: await idOf(email), joinedAt: daysAgoAt(5 - index, 20) },
    });
  }
  const shared = sets.get(DEMO_GROUP.sharedSet);
  if (shared) {
    await prisma.groupStudySet.create({ data: { groupId: group.id, topicId: shared.id, sharedById: leaderId } });
  }
  for (const [index, post] of DEMO_GROUP.posts.entries()) {
    await prisma.post.create({
      data: {
        authorId: await idOf(post.author),
        groupId: group.id,
        title: post.title,
        body: post.body,
        createdAt: daysAgoAt(3 - index, 21),
      },
    });
  }
  console.log(`  Nhóm lớp: thêm "${DEMO_GROUP.name}"`);
}

async function uniqueGroupCode(prisma: PrismaClient): Promise<string> {
  for (;;) {
    const code = String(randomInt(10_000_000, 100_000_000));
    const taken = await prisma.group.findUnique({ where: { code }, select: { id: true } });
    if (!taken) return code;
  }
}

// ---------------------------------------------------------------------------
// Thói quen, mục tiêu
// ---------------------------------------------------------------------------

async function seedHabitsAndGoals(prisma: PrismaClient, idOf: (email: string) => Promise<number>): Promise<void> {
  let created = 0;
  const today = toLocalDate(new Date(), TIMEZONE);
  for (const [index, seed] of DEMO_USERS.entries()) {
    const userId = await idOf(seed.email);
    if ((await prisma.habit.count({ where: { userId } })) > 0) continue;

    const vocabGoal = await prisma.goal.create({
      data: {
        userId,
        type: GoalType.VOCAB_PER_DAY,
        targetValue: 5 + (index % 3) * 2,
        period: GoalPeriod.DAILY,
        startDate: dbDate(addDays(today, -40)),
        endDate: dbDate(addDays(today, 50)),
      },
    });
    await prisma.goal.create({
      data: {
        userId,
        type: GoalType.STREAK_TARGET,
        targetValue: 90,
        period: GoalPeriod.TOTAL,
        startDate: dbDate(addDays(today, -40)),
      },
    });
    if (index % 2 === 0) {
      await prisma.goal.create({
        data: {
          userId,
          type: GoalType.LESSONS_PER_WEEK,
          targetValue: 4,
          period: GoalPeriod.WEEKLY,
          startDate: dbDate(addDays(today, -30)),
          endDate: dbDate(addDays(today, 30)),
        },
      });
    }

    await prisma.habit.create({
      data: {
        userId,
        name: 'Học từ mới mỗi ngày',
        frequency: HabitFrequency.DAILY,
        autoActivity: ActivityType.VOCAB_LEARNED,
        targetAmount: 5,
        minAmount: 2,
        unit: 'từ',
        goalId: vocabGoal.id,
        createdAt: daysAgoAt(40, 9),
      },
    });
    await prisma.habit.create({
      data: {
        userId,
        name: index % 2 === 0 ? 'Nghe podcast tiếng Anh' : 'Đọc một bài báo tiếng Anh',
        frequency: index % 3 === 0 ? HabitFrequency.WEEKLY : HabitFrequency.DAILY,
        timesPerWeek: index % 3 === 0 ? 4 : null,
        targetAmount: 15,
        minAmount: 5,
        unit: 'phút',
        reminderTime: '20:30',
        createdAt: daysAgoAt(40, 9),
      },
    });
    created += 1;
  }
  console.log(`  Thói quen và mục tiêu: thêm cho ${created} người học`);
}

// ---------------------------------------------------------------------------
// Lịch sử học — giả lập từng ngày
// ---------------------------------------------------------------------------

interface CardState {
  srs: SrsState;
  lapses: number;
  correctCount: number;
  wrongCount: number;
  lastReviewedAt: Date;
}

type SetInfo = { id: number; ownerId: number | null; visibility: string; cardIds: number[] };

/**
 * Một lượt trả lời: đúng đường của app thật — `reviewCard` cho lịch ôn, `applyAnswerCounters`
 * cho nhóm Yếu, thẻ mới ghi `VOCAB_LEARNED`, thẻ đã có lịch ghi `FLASHCARD_REVIEWED`.
 */
function simulateAnswer(input: {
  userId: number;
  cardId: number;
  isNew: boolean;
  day: string;
  mode: StudyMode;
  at: Date;
  sessionKey: string;
  accuracy: number;
  rng: () => number;
  states: Map<number, CardState>;
  logs: Prisma.ActivityLogCreateManyInput[];
  reviews: Prisma.CardReviewCreateManyInput[];
}): { at: Date; isCorrect: boolean } {
  const { userId, cardId, isNew, day, mode, rng, states } = input;
  const previous = states.get(cardId);
  const isCorrect = rng() < input.accuracy;
  const quality: ReviewQuality =
    mode === StudyMode.MULTIPLE_CHOICE
      ? qualityForMultipleChoice(isCorrect)
      : RATING_QUALITY[isCorrect ? (rng() < 0.3 ? ReviewRating.EASY : ReviewRating.GOOD) : ReviewRating.AGAIN];
  const before = previous?.srs ?? initialSrsState(day);
  const next = reviewCard(before, quality, day);
  const counters = applyAnswerCounters(
    {
      lapses: previous?.lapses ?? 0,
      correctCount: previous?.correctCount ?? 0,
      wrongCount: previous?.wrongCount ?? 0,
    },
    quality,
  );
  const at = new Date(input.at.getTime() + (8 + Math.floor(rng() * 30)) * 1000);
  states.set(cardId, { srs: next, ...counters, lastReviewedAt: at });

  input.logs.push({
    userId,
    type: isNew ? ActivityType.VOCAB_LEARNED : ActivityType.FLASHCARD_REVIEWED,
    refId: cardId,
    value: 1,
    occurredAt: at,
    localDate: dbDate(day),
  });
  input.reviews.push({
    userId,
    vocabularyId: cardId,
    mode,
    isCorrect,
    quality: Number(quality),
    responseMs: 1_500 + Math.floor(rng() * 7_000),
    intervalBefore: before.intervalDays,
    intervalAfter: next.intervalDays,
    attemptKey: createHash('sha256').update(`demo:${userId}:${day}:${cardId}`).digest('hex'),
    sessionKey: input.sessionKey,
    reviewedAt: at,
  });
  return { at, isCorrect };
}

/** Thẻ người học đọc được: bộ "Hệ thống", bộ công khai, bộ của chính mình. */
function readablePool(sets: Iterable<SetInfo>, learnerId: number, rng: () => number): number[] {
  return shuffle(
    [...sets]
      .filter((set) => set.ownerId === null || set.ownerId === learnerId || set.visibility === 'PUBLIC')
      .flatMap((set) => set.cardIds),
    rng,
  );
}

function progressRows(userId: number, states: ReadonlyMap<number, CardState>): Prisma.UserVocabProgressCreateManyInput[] {
  return [...states.entries()].map(([vocabularyId, state]) => ({
    userId,
    vocabularyId,
    repetitions: state.srs.repetitions,
    intervalDays: state.srs.intervalDays,
    easeFactor: state.srs.easeFactor,
    nextReviewDate: dbDate(state.srs.nextReviewDate),
    lastReviewedAt: state.lastReviewedAt,
    lapses: state.lapses,
    correctCount: state.correctCount,
    wrongCount: state.wrongCount,
  }));
}

async function seedStudy(
  prisma: PrismaClient,
  sets: ReadonlyMap<string, SetInfo>,
): Promise<void> {
  const allDemoCardIds = [...sets.values()].flatMap((set) => set.cardIds);
  const learners = await prisma.user.findMany({
    where: { role: UserRole.USER, status: UserStatus.ACTIVE },
    select: { id: true, email: true, createdAt: true },
    orderBy: { id: 'asc' },
  });
  const today = toLocalDate(new Date(), TIMEZONE);
  const demoEmails = new Set(DEMO_USERS.map((user) => user.email));

  let simulated = 0;
  for (const learner of learners) {
    const already = await prisma.userVocabProgress.count({
      where: { userId: learner.id, vocabularyId: { in: allDemoCardIds } },
    });
    if (already > 0 || EMPTY_STATE_ACCOUNTS.has(learner.email)) continue;

    const rng = mulberry32(hashOf(learner.email));
    const persona = {
      rate: 0.45 + rng() * 0.5,
      accuracy: 0.62 + rng() * 0.33,
      newPerDay: 3 + Math.floor(rng() * 6),
      reviewCap: 10 + Math.floor(rng() * 20),
      // Số ngày gần nhất chắc chắn có học: tạo ra chuỗi đang giữ với độ dài khác nhau.
      tail: rng() < 0.2 ? 0 : 1 + Math.floor(rng() * 28),
      hour: 7 + Math.floor(rng() * 15),
    };

    const pool = readablePool(sets.values(), learner.id, rng);

    const accountAgeDays = Math.floor((Date.now() - learner.createdAt.getTime()) / 86_400_000);
    const firstOffset = Math.min(SIMULATED_DAYS, demoEmails.has(learner.email) ? accountAgeDays : SIMULATED_DAYS);

    const states = new Map<number, CardState>();
    const logs: Prisma.ActivityLogCreateManyInput[] = [];
    const reviews: Prisma.CardReviewCreateManyInput[] = [];
    const coins: Prisma.CoinTransactionCreateManyInput[] = [];
    const logins: Prisma.LoginEventCreateManyInput[] = [];
    let nextNew = 0;
    let lastLoginAt: Date | null = null;

    for (let offset = firstOffset; offset >= 0; offset -= 1) {
      const active = offset < persona.tail || rng() < persona.rate;
      if (!active) continue;

      const day = addDays(today, -offset);
      const localDate = dbDate(day);
      let at = daysAgoAt(offset, persona.hour + (rng() < 0.3 ? 1 : 0), Math.floor(rng() * 50));
      // Hôm nay chưa qua giờ học thường lệ thì coi như chưa học. Dời giờ về "vài phút trước"
      // là sai khi seed chạy lúc nửa đêm: giờ đó thuộc hôm qua, lệch với `local_date`.
      if (at.getTime() + 60 * 60_000 > Date.now()) continue;
      const sessionKey = uuidFrom(`${learner.id}:${day}`);
      const mode = rng() < 0.5 ? StudyMode.FLASHCARD : StudyMode.MULTIPLE_CHOICE;
      let correctInSession = 0;
      let reviewed = 0;
      let learned = 0;

      logins.push({
        userId: learner.id,
        email: learner.email,
        success: true,
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0 (seed-demo)',
        createdAt: new Date(at.getTime() - 3 * 60_000),
      });
      if (rng() < 0.05) {
        logins.push({
          userId: learner.id,
          email: learner.email,
          success: false,
          reason: LoginFailReason.WRONG_PASSWORD,
          ipAddress: '127.0.0.1',
          userAgent: 'Mozilla/5.0 (seed-demo)',
          createdAt: new Date(at.getTime() - 4 * 60_000),
        });
      }
      lastLoginAt = new Date(at.getTime() - 3 * 60_000);

      const answer = (cardId: number, isNew: boolean): void => {
        const result = simulateAnswer({
          userId: learner.id,
          cardId,
          isNew,
          day,
          mode,
          at,
          sessionKey,
          accuracy: persona.accuracy,
          rng,
          states,
          logs,
          reviews,
        });
        at = result.at;
        if (result.isCorrect) correctInSession += 1;
      };

      // Ôn thẻ tới hạn trước (cũ nhất trước), rồi mới học thẻ mới — như màn Ôn tập.
      const due = [...states.entries()]
        .filter(([, state]) => state.srs.nextReviewDate <= day)
        .sort((a, b) => (a[1].srs.nextReviewDate < b[1].srs.nextReviewDate ? -1 : 1))
        .slice(0, persona.reviewCap)
        .map(([cardId]) => cardId);
      for (const cardId of due) {
        answer(cardId, false);
        reviewed += 1;
      }
      const newCount = Math.max(1, persona.newPerDay + Math.floor(rng() * 3) - 1);
      for (let i = 0; i < newCount && nextNew < pool.length; i += 1) {
        answer(pool[nextNew]!, true);
        nextNew += 1;
        learned += 1;
      }
      if (reviewed + learned === 0) continue;

      logs.push({
        userId: learner.id,
        type: ActivityType.QUIZ_COMPLETED,
        value: correctInSession,
        occurredAt: new Date(at.getTime() + 60_000),
        localDate,
        dedupeKey: `SESSION:${sessionKey}`,
      });

      // Xu: điểm danh phần lớn các ngày học, nhận thưởng nhiệm vụ đã đạt thật.
      if (rng() < 0.85) {
        coins.push({
          userId: learner.id,
          amount: DAILY_CHECKIN_REWARD,
          reason: CoinReason.DAILY_CHECKIN,
          dedupeKey: checkInDedupeKey(day),
          localDate,
          createdAt: new Date(at.getTime() - 2 * 60_000),
        });
      }
      for (const mission of DAILY_MISSIONS) {
        const done =
          (mission.activityType === ActivityType.VOCAB_LEARNED && learned >= mission.target) ||
          (mission.activityType === ActivityType.FLASHCARD_REVIEWED && reviewed >= mission.target);
        if (!done) continue;
        coins.push({
          userId: learner.id,
          amount: mission.reward,
          reason: CoinReason.MISSION_CLAIM,
          dedupeKey: missionDedupeKey(mission.id, day),
          localDate,
          createdAt: new Date(at.getTime() + 2 * 60_000),
        });
      }
    }

    // Thói quen tích tay: tối đa một dòng HABIT_CHECKIN mỗi ngày, đúng quy tắc của app.
    // Chỉ cho người học demo: thói quen của tài khoản cũ đã có lịch sử tích riêng.
    const manualHabits = !demoEmails.has(learner.email) ? [] : await prisma.habit.findMany({
      where: { userId: learner.id, autoActivity: null, isActive: true },
      select: { id: true, createdAt: true },
    });
    const checkIns: Prisma.HabitCheckInCreateManyInput[] = [];
    if (manualHabits.length > 0) {
      for (let offset = Math.min(firstOffset, 40); offset >= 0; offset -= 1) {
        if (rng() > 0.6) continue;
        const day = addDays(today, -offset);
        const at = daysAgoAt(offset, 20, 45);
        if (at.getTime() > Date.now()) continue;
        for (const habit of manualHabits) {
          if (habit.createdAt > at) continue;
          checkIns.push({
            habitId: habit.id,
            userId: learner.id,
            localDate: dbDate(day),
            amount: rng() < 0.25 ? 5 : 15,
            createdAt: at,
          });
        }
        logs.push({
          userId: learner.id,
          type: ActivityType.HABIT_CHECKIN,
          value: 1,
          occurredAt: at,
          localDate: dbDate(day),
          dedupeKey: `HABIT_CHECKIN:${day}`,
        });
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.userVocabProgress.createMany({ data: progressRows(learner.id, states), skipDuplicates: true });
      await tx.activityLog.createMany({ data: logs, skipDuplicates: true });
      await tx.cardReview.createMany({ data: reviews, skipDuplicates: true });
      await tx.coinTransaction.createMany({ data: coins, skipDuplicates: true });
      await tx.habitCheckIn.createMany({ data: checkIns, skipDuplicates: true });
      await tx.loginEvent.createMany({ data: logins });
      if (lastLoginAt) {
        await tx.user.updateMany({
          where: { id: learner.id, OR: [{ lastLoginAt: null }, { lastLoginAt: { lt: lastLoginAt } }] },
          data: { lastLoginAt },
        });
      }
    });
    const streak = await recomputeStreak(prisma, learner.id);
    simulated += 1;
    console.log(
      `  ${learner.email}: ${states.size} thẻ, ${reviews.length} lượt trả lời, chuỗi ${streak.currentStreak} ngày`,
    );
  }
  console.log(`  Lịch sử học: giả lập cho ${simulated}/${learners.length} người học`);
}

/**
 * Lịch sử học trên đợt bộ thẻ thứ hai: một phiên ngắn thêm vào những ngày người học ĐÃ có
 * phiên học, ngay sau phiên đó. Không thêm ngày học mới nên chuỗi, lượt đăng nhập và xu
 * giữ nguyên — chỉ có thêm thẻ, lượt trả lời và XP.
 */
async function seedExtraStudy(prisma: PrismaClient, sets: ReadonlyMap<string, SetInfo>): Promise<void> {
  const extraCardIds = [...sets.values()].flatMap((set) => set.cardIds);
  const learners = await prisma.user.findMany({
    where: { role: UserRole.USER, status: UserStatus.ACTIVE },
    select: { id: true, email: true },
    orderBy: { id: 'asc' },
  });
  const today = toLocalDate(new Date(), TIMEZONE);
  const since = dbDate(addDays(today, -SIMULATED_DAYS));

  let simulated = 0;
  let answers = 0;
  for (const learner of learners) {
    if (EMPTY_STATE_ACCOUNTS.has(learner.email)) continue;
    const already = await prisma.userVocabProgress.count({
      where: { userId: learner.id, vocabularyId: { in: extraCardIds } },
    });
    if (already > 0) continue;

    // Mốc cuối của mỗi ngày đã có phiên học — phiên mới bắt đầu sau đó vài phút.
    const days = await prisma.activityLog.groupBy({
      by: ['localDate'],
      where: { userId: learner.id, type: ActivityType.QUIZ_COMPLETED, localDate: { gte: since } },
      _max: { occurredAt: true },
      orderBy: { localDate: 'asc' },
    });
    if (days.length === 0) continue;

    const rng = mulberry32(hashOf(`${learner.email}:extra`));
    const accuracy = 0.6 + rng() * 0.35;
    const pool = readablePool(sets.values(), learner.id, rng);
    const states = new Map<number, CardState>();
    const logs: Prisma.ActivityLogCreateManyInput[] = [];
    const reviews: Prisma.CardReviewCreateManyInput[] = [];
    let nextNew = 0;

    for (const row of days) {
      if (rng() > 0.55 || !row._max.occurredAt) continue;
      const day = row.localDate.toISOString().slice(0, 10);
      let at = new Date(row._max.occurredAt.getTime() + (5 + Math.floor(rng() * 20)) * 60_000);
      // Phiên phụ phải nằm trọn trong cùng ngày local và không chạm tới hiện tại.
      const dayEnd = new Date(`${addDays(day, 1)}T00:00:00+07:00`).getTime();
      if (at.getTime() + 30 * 60_000 > Math.min(dayEnd, Date.now())) continue;

      const sessionKey = uuidFrom(`${learner.id}:${day}:extra`);
      const mode = rng() < 0.5 ? StudyMode.FLASHCARD : StudyMode.MULTIPLE_CHOICE;
      let correct = 0;
      const answer = (cardId: number, isNew: boolean): void => {
        const result = simulateAnswer({
          userId: learner.id,
          cardId,
          isNew,
          day,
          mode,
          at,
          sessionKey,
          accuracy,
          rng,
          states,
          logs,
          reviews,
        });
        at = result.at;
        if (result.isCorrect) correct += 1;
      };

      const due = [...states.entries()]
        .filter(([, state]) => state.srs.nextReviewDate <= day)
        .slice(0, 8)
        .map(([cardId]) => cardId);
      due.forEach((cardId) => answer(cardId, false));
      const newCount = 2 + Math.floor(rng() * 3);
      let learned = 0;
      for (let i = 0; i < newCount && nextNew < pool.length; i += 1) {
        answer(pool[nextNew]!, true);
        nextNew += 1;
        learned += 1;
      }
      if (due.length + learned === 0) continue;

      logs.push({
        userId: learner.id,
        type: ActivityType.QUIZ_COMPLETED,
        value: correct,
        occurredAt: new Date(at.getTime() + 60_000),
        localDate: dbDate(day),
        dedupeKey: `SESSION:${sessionKey}`,
      });
    }
    if (states.size === 0) continue;

    await prisma.$transaction(async (tx) => {
      await tx.userVocabProgress.createMany({ data: progressRows(learner.id, states), skipDuplicates: true });
      await tx.activityLog.createMany({ data: logs, skipDuplicates: true });
      await tx.cardReview.createMany({ data: reviews, skipDuplicates: true });
    });
    simulated += 1;
    answers += reviews.length;
  }
  console.log(`  Lịch sử học đợt bộ thẻ thứ hai: ${simulated} người học, ${answers} lượt trả lời`);
}

// ---------------------------------------------------------------------------
// Khung ảnh đại diện, thông báo
// ---------------------------------------------------------------------------

/** Vài người học demo mua và đeo một khung — trừ xu bằng một dòng âm như app thật. */
async function seedShopFrames(prisma: PrismaClient, idOf: (email: string) => Promise<number>): Promise<void> {
  const frameType = await prisma.shopItemType.findFirst({ where: { slug: 'AVATAR_FRAME' } });
  if (!frameType) return;
  const frames = await prisma.shopItem.findMany({
    where: { typeId: frameType.id, isActive: true },
    orderBy: { price: 'asc' },
    take: 4,
  });
  if (frames.length === 0) return;

  let bought = 0;
  const buyers = ['minh.anh@enghabit.com', 'phuong.linh@enghabit.com', 'my.duyen@enghabit.com', 'quoc.bao@enghabit.com'];
  const today = toLocalDate(new Date(), TIMEZONE);
  for (const [index, email] of buyers.entries()) {
    const userId = await idOf(email);
    const frame = frames[index % frames.length]!;
    if (await prisma.userItem.findUnique({ where: { userId_itemId: { userId, itemId: frame.id } } })) continue;
    const balance = await prisma.coinTransaction.aggregate({ where: { userId }, _sum: { amount: true } });
    if ((balance._sum.amount ?? 0) < frame.price) continue;

    await prisma.$transaction([
      prisma.coinTransaction.create({
        data: {
          userId,
          amount: -frame.price,
          reason: CoinReason.SHOP_PURCHASE,
          dedupeKey: shopItemDedupeKey(frame.id),
          localDate: dbDate(today),
        },
      }),
      prisma.userItem.create({ data: { userId, itemId: frame.id, pricePaid: frame.price } }),
      prisma.userEquippedItem.upsert({
        where: { userId_typeId: { userId, typeId: frameType.id } },
        create: { userId, typeId: frameType.id, itemId: frame.id },
        update: { itemId: frame.id },
      }),
    ]);
    bought += 1;
  }
  console.log(`  Khung ảnh đại diện: ${bought} người học mua và đeo`);
}

async function seedNotifications(prisma: PrismaClient, idOf: (email: string) => Promise<number>): Promise<void> {
  const today = toLocalDate(new Date(), TIMEZONE);
  const rows: Prisma.NotificationCreateManyInput[] = [];
  for (const [index, seed] of DEMO_USERS.entries()) {
    const userId = await idOf(seed.email);
    const due = await prisma.userVocabProgress.count({ where: { userId, nextReviewDate: { lte: dbDate(today) } } });
    if (due > 0) {
      rows.push({
        userId,
        type: NotificationType.REVIEW_DUE,
        title: 'Có thẻ cần ôn',
        body: `Bạn có ${due} thẻ tới hạn ôn hôm nay.`,
        link: '/review',
        dedupeKey: `REVIEW_DUE:${today}`,
        createdAt: daysAgoAt(0, 7),
      });
    }
    rows.push({
      userId,
      type: NotificationType.DAILY_REMINDER,
      title: 'Đến giờ học rồi!',
      body: 'Dành 10 phút ôn thẻ để giữ chuỗi ngày học nhé.',
      link: '/review',
      dedupeKey: `DAILY_REMINDER:DEMO:${addDays(today, -1)}`,
      createdAt: daysAgoAt(1, 21),
      readAt: index % 2 === 0 ? daysAgoAt(1, 22) : null,
    });
  }
  const { count } = await prisma.notification.createMany({ data: rows, skipDuplicates: true });
  console.log(`  Thông báo: thêm ${count}`);
}

// ---------------------------------------------------------------------------
// Tiện ích
// ---------------------------------------------------------------------------

/** Thời điểm UTC ứng với `hour:minute` giờ Việt Nam, cách hôm nay `days` ngày. */
function daysAgoAt(days: number, hour: number, minute = 0): Date {
  const day = addDays(toLocalDate(new Date(), TIMEZONE), -days);
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d, hour - 7, minute, 0));
}

/** Ngày local dạng chuỗi → giá trị cho cột DATE. */
function dbDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function hashOf(text: string): number {
  return createHash('sha256').update(text).digest().readUInt32BE(0);
}

/** PRNG có hạt giống: mỗi người học một "tính cách" cố định giữa các lần chạy. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

/** Mã phiên dạng UUID suy từ khoá cố định — cột `session_key` là char(36). */
function uuidFrom(text: string): string {
  const hex = createHash('sha256').update(text).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

// Chạy trực tiếp: `tsx prisma/seed-demo.ts`.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const prisma = new PrismaClient();
  console.log('Seed dữ liệu demo...');
  seedDemo(prisma)
    .then(() => console.log('Xong. Mọi tài khoản demo dùng mật khẩu A1234567'))
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => void prisma.$disconnect());
}
