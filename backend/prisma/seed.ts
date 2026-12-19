import {
  BookingStatus,
  CourtStatus,
  DayType,
  HistoryActorType,
  MatchRequestStatus,
  MatchStatus,
  PaymentStatus,
  PriceRateType,
  PrismaClient,
  SkillLevel,
  UserRole,
  VenueStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DEFAULT_SEED_PASSWORD = 'SportSlot@123';

// Deterministic UUIDs cho dữ liệu seed nhằm đảm bảo idempotent 100% khi chạy lặp nhiều lần
const SEED_IDS = {
  venues: {
    bachKhoa: '11111111-1111-4111-8111-111111111101',
    cauGiay: '11111111-1111-4111-8111-111111111102',
    thanhXuan: '11111111-1111-4111-8111-111111111103',
  },
  courts: {
    bk1: '22222222-2222-4222-8222-222222222101',
    bk2: '22222222-2222-4222-8222-222222222102',
    bk3: '22222222-2222-4222-8222-222222222103',
    bk4: '22222222-2222-4222-8222-222222222104',
    cgA: '22222222-2222-4222-8222-222222222201',
    cgB: '22222222-2222-4222-8222-222222222202',
    cgC: '22222222-2222-4222-8222-222222222203',
    tx1: '22222222-2222-4222-8222-222222222301',
    tx2: '22222222-2222-4222-8222-222222222302',
  },
  matchPosts: {
    bkTomorrow: '33333333-3333-4333-8333-333333333101',
  },
};

function toPgTime(hhmm: string): Date {
  return new Date(`1970-01-01T${hhmm}:00.000Z`);
}

function getHanoiDateString(offsetDays: number): string {
  const now = new Date();
  const hanoiMs = now.getTime() + 7 * 60 * 60 * 1000 + offsetDays * 24 * 60 * 60 * 1000;
  const hanoiDate = new Date(hanoiMs);
  const year = hanoiDate.getUTCFullYear();
  const month = String(hanoiDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(hanoiDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toPgDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function toHanoiTimestamp(dateStr: string, hhmm: string): Date {
  return new Date(`${dateStr}T${hhmm}:00+07:00`);
}

function isWeekendDate(dateStr: string): boolean {
  const dow = new Date(`${dateStr}T12:00:00+07:00`).getUTCDay(); // 0 = CN, 6 = T7
  return dow === 0 || dow === 6;
}

async function upsertOperatingHours(
  venueId: string,
  openTime: string,
  closeTime: string,
): Promise<void> {
  for (let dayOfWeek = 1; dayOfWeek <= 7; dayOfWeek++) {
    await prisma.operatingHour.upsert({
      where: {
        venueId_dayOfWeek: { venueId, dayOfWeek },
      },
      update: {
        openTime: toPgTime(openTime),
        closeTime: toPgTime(closeTime),
        isClosed: false,
      },
      create: {
        venueId,
        dayOfWeek,
        openTime: toPgTime(openTime),
        closeTime: toPgTime(closeTime),
        isClosed: false,
      },
    });
  }
}

async function replaceVenueBasePriceRules(
  venueId: string,
  rules: Array<{
    dayType: DayType;
    rateType: PriceRateType;
    startTime: string;
    endTime: string;
    hourlyPrice: number;
  }>,
): Promise<void> {
  await prisma.priceRule.deleteMany({
    where: { venueId, courtId: null },
  });

  await prisma.priceRule.createMany({
    data: rules.map((r) => ({
      venueId,
      courtId: null,
      dayType: r.dayType,
      rateType: r.rateType,
      startTime: toPgTime(r.startTime),
      endTime: toPgTime(r.endTime),
      hourlyPrice: r.hourlyPrice,
    })),
  });
}

async function seedBookingWithSlots(params: {
  bookingCode: string;
  playerId: string;
  venueId: string;
  courtId: string;
  playDateStr: string;
  slots: Array<{
    start: string;
    end: string;
    rateType: PriceRateType;
    slotPrice: number;
  }>;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  isActiveSlots: boolean;
  playerNote?: string;
  submittedAt?: Date;
  confirmedAt?: Date;
  completedAt?: Date;
  histories: Array<{
    fromStatus: BookingStatus | null;
    toStatus: BookingStatus;
    actorId: string | null;
    actorType: HistoryActorType;
    reason?: string;
  }>;
}) {
  const existing = await prisma.booking.findUnique({
    where: { bookingCode: params.bookingCode },
  });

  if (existing) {
    return existing;
  }

  const firstSlot = params.slots[0];
  const lastSlot = params.slots[params.slots.length - 1];
  const totalPrice = params.slots.reduce((sum, s) => sum + s.slotPrice, 0);
  const paidAmount = params.paymentStatus === PaymentStatus.PAID_AT_VENUE ? totalPrice : 0;

  return prisma.booking.create({
    data: {
      bookingCode: params.bookingCode,
      playerId: params.playerId,
      venueId: params.venueId,
      courtId: params.courtId,
      playDate: toPgDate(params.playDateStr),
      startTime: toPgTime(firstSlot.start),
      endTime: toPgTime(lastSlot.end),
      playStartAt: toHanoiTimestamp(params.playDateStr, firstSlot.start),
      playEndAt: toHanoiTimestamp(params.playDateStr, lastSlot.end),
      slotCount: params.slots.length,
      status: params.status,
      paymentStatus: params.paymentStatus,
      totalPrice,
      depositAmount: 0,
      paidAmount,
      submittedAt: params.submittedAt ?? null,
      confirmedAt: params.confirmedAt ?? null,
      completedAt: params.completedAt ?? null,
      playerNote: params.playerNote ?? null,
      slots: {
        create: params.slots.map((s) => ({
          venueId: params.venueId,
          courtId: params.courtId,
          playDate: toPgDate(params.playDateStr),
          slotStartTime: toPgTime(s.start),
          slotEndTime: toPgTime(s.end),
          rateType: s.rateType,
          slotPrice: s.slotPrice,
          isActive: params.isActiveSlots,
        })),
      },
      statusHistories: {
        create: params.histories.map((h) => ({
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          actorId: h.actorId,
          actorType: h.actorType,
          reason: h.reason ?? null,
        })),
      },
    },
  });
}

async function main(): Promise<void> {
  console.log('🌱 Seeding SportSlot database (idempotent)...');

  const passwordHash = await bcrypt.hash(DEFAULT_SEED_PASSWORD, 10);

  // ==========================================================================
  // 1. TÀI KHOẢN MẪU CHO 3 VAI TRÒ (1 ADMIN, 2 OWNER, 4 PLAYER)
  // ==========================================================================
  const admin = await prisma.user.upsert({
    where: { email: 'admin@sportslot.vn' },
    update: { fullName: 'Quản trị viên SportSlot', phone: '0900000001' },
    create: {
      email: 'admin@sportslot.vn',
      passwordHash,
      fullName: 'Quản trị viên SportSlot',
      phone: '0900000001',
      role: UserRole.ADMIN,
    },
  });

  const owner1 = await prisma.user.upsert({
    where: { email: 'owner1@sportslot.vn' },
    update: { fullName: 'Nguyễn Minh Quân', phone: '0911000001' },
    create: {
      email: 'owner1@sportslot.vn',
      passwordHash,
      fullName: 'Nguyễn Minh Quân',
      phone: '0911000001',
      role: UserRole.OWNER,
    },
  });

  const owner2 = await prisma.user.upsert({
    where: { email: 'owner2@sportslot.vn' },
    update: { fullName: 'Trần Hoàng Long', phone: '0911000002' },
    create: {
      email: 'owner2@sportslot.vn',
      passwordHash,
      fullName: 'Trần Hoàng Long',
      phone: '0911000002',
      role: UserRole.OWNER,
    },
  });

  const player1 = await prisma.user.upsert({
    where: { email: 'player1@sportslot.vn' },
    update: { fullName: 'Lê Văn Anh', phone: '0988000001', skillLevel: SkillLevel.INTERMEDIATE },
    create: {
      email: 'player1@sportslot.vn',
      passwordHash,
      fullName: 'Lê Văn Anh',
      phone: '0988000001',
      role: UserRole.PLAYER,
      skillLevel: SkillLevel.INTERMEDIATE,
    },
  });

  const player2 = await prisma.user.upsert({
    where: { email: 'player2@sportslot.vn' },
    update: { fullName: 'Phạm Thị Linh', phone: '0988000002', skillLevel: SkillLevel.INTERMEDIATE },
    create: {
      email: 'player2@sportslot.vn',
      passwordHash,
      fullName: 'Phạm Thị Linh',
      phone: '0988000002',
      role: UserRole.PLAYER,
      skillLevel: SkillLevel.INTERMEDIATE,
    },
  });

  const player3 = await prisma.user.upsert({
    where: { email: 'player3@sportslot.vn' },
    update: { fullName: 'Hoàng Đức Mạnh', phone: '0988000003', skillLevel: SkillLevel.ADVANCED },
    create: {
      email: 'player3@sportslot.vn',
      passwordHash,
      fullName: 'Hoàng Đức Mạnh',
      phone: '0988000003',
      role: UserRole.PLAYER,
      skillLevel: SkillLevel.ADVANCED,
    },
  });

  await prisma.user.upsert({
    where: { email: 'player4@sportslot.vn' },
    update: { fullName: 'Đỗ Thu Trang', phone: '0988000004', skillLevel: SkillLevel.BEGINNER },
    create: {
      email: 'player4@sportslot.vn',
      passwordHash,
      fullName: 'Đỗ Thu Trang',
      phone: '0988000004',
      role: UserRole.PLAYER,
      skillLevel: SkillLevel.BEGINNER,
    },
  });

  // ==========================================================================
  // 2. 3 CƠ SỞ CẦU LÔNG MẪU TẠI HÀ NỘI
  // ==========================================================================

  // Cơ sở 1: Cụm sân Bách Khoa Badminton (Đã duyệt = ACTIVE, auto_confirm = true, 4 sân, 05:30-22:30)
  const bachKhoaVenue = await prisma.venue.upsert({
    where: { id: SEED_IDS.venues.bachKhoa },
    update: {
      name: 'Cụm sân Bách Khoa Badminton',
      autoConfirm: true,
      status: VenueStatus.ACTIVE,
      approvedBy: admin.id,
    },
    create: {
      id: SEED_IDS.venues.bachKhoa,
      ownerId: owner1.id,
      name: 'Cụm sân Bách Khoa Badminton',
      address: 'Số 1 Đại Cồ Việt, Phường Bách Khoa',
      district: 'Hai Bà Trưng',
      city: 'Hà Nội',
      phone: '0911000001',
      description:
        'Cụm 4 sân thảm PVC tiêu chuẩn thi đấu gần Đại học Bách Khoa Hà Nội, ánh sáng chống chói, tự động xác nhận đơn.',
      amenities: ['PARKING', 'SHOWER', 'CANTEEN', 'WIFI', 'RACKET_RENTAL'],
      autoConfirm: true,
      status: VenueStatus.ACTIVE,
      approvedBy: admin.id,
      approvedAt: new Date(),
    },
  });

  // Cơ sở 2: Cụm sân Cầu Giấy Arena (Đã duyệt = ACTIVE, auto_confirm = false, 3 sân, 06:00-23:00)
  const cauGiayVenue = await prisma.venue.upsert({
    where: { id: SEED_IDS.venues.cauGiay },
    update: {
      name: 'Cụm sân Cầu Giấy Arena',
      autoConfirm: false,
      status: VenueStatus.ACTIVE,
      approvedBy: admin.id,
    },
    create: {
      id: SEED_IDS.venues.cauGiay,
      ownerId: owner2.id,
      name: 'Cụm sân Cầu Giấy Arena',
      address: 'Số 68 Trần Thái Tông, Phường Dịch Vọng Hậu',
      district: 'Cầu Giấy',
      city: 'Hà Nội',
      phone: '0911000002',
      description:
        '3 sân cầu lông trong nhà trần cao thoáng mát khu vực Cầu Giấy, chủ sân xác nhận đơn trực tiếp trong vòng 30 phút.',
      amenities: ['PARKING', 'SHOWER', 'CANTEEN', 'WIFI'],
      autoConfirm: false,
      status: VenueStatus.ACTIVE,
      approvedBy: admin.id,
      approvedAt: new Date(),
    },
  });

  // Cơ sở 3: Cụm sân Thanh Xuân Center (PENDING_APPROVAL, 2 sân, 06:00-22:00)
  const thanhXuanVenue = await prisma.venue.upsert({
    where: { id: SEED_IDS.venues.thanhXuan },
    update: {
      name: 'Cụm sân Thanh Xuân Center',
      autoConfirm: false,
      status: VenueStatus.PENDING_APPROVAL,
    },
    create: {
      id: SEED_IDS.venues.thanhXuan,
      ownerId: owner2.id,
      name: 'Cụm sân Thanh Xuân Center',
      address: 'Số 120 Nguyễn Trãi, Phường Thượng Đình',
      district: 'Thanh Xuân',
      city: 'Hà Nội',
      phone: '0911000002',
      description:
        'Cơ sở mới khai trương khu vực Thanh Xuân với 2 sân gỗ chống trượt, đang chờ Quản trị viên kiểm duyệt.',
      amenities: ['PARKING', 'WIFI'],
      autoConfirm: false,
      status: VenueStatus.PENDING_APPROVAL,
    },
  });

  // Sân con cho cả 3 cơ sở
  const courtSeeds = [
    { id: SEED_IDS.courts.bk1, venueId: bachKhoaVenue.id, name: 'Sân 1', surfaceType: 'THAM_PVC', displayOrder: 1 },
    { id: SEED_IDS.courts.bk2, venueId: bachKhoaVenue.id, name: 'Sân 2', surfaceType: 'THAM_PVC', displayOrder: 2 },
    { id: SEED_IDS.courts.bk3, venueId: bachKhoaVenue.id, name: 'Sân 3', surfaceType: 'THAM_PVC', displayOrder: 3 },
    { id: SEED_IDS.courts.bk4, venueId: bachKhoaVenue.id, name: 'Sân 4', surfaceType: 'THAM_PVC', displayOrder: 4 },
    { id: SEED_IDS.courts.cgA, venueId: cauGiayVenue.id, name: 'Sân A', surfaceType: 'THAM_PVC', displayOrder: 1 },
    { id: SEED_IDS.courts.cgB, venueId: cauGiayVenue.id, name: 'Sân B', surfaceType: 'THAM_PVC', displayOrder: 2 },
    { id: SEED_IDS.courts.cgC, venueId: cauGiayVenue.id, name: 'Sân C', surfaceType: 'THAM_PVC', displayOrder: 3 },
    { id: SEED_IDS.courts.tx1, venueId: thanhXuanVenue.id, name: 'Sân 1', surfaceType: 'SAN_GO', displayOrder: 1 },
    { id: SEED_IDS.courts.tx2, venueId: thanhXuanVenue.id, name: 'Sân 2', surfaceType: 'SAN_GO', displayOrder: 2 },
  ];

  for (const c of courtSeeds) {
    await prisma.court.upsert({
      where: { id: c.id },
      update: { name: c.name, surfaceType: c.surfaceType, displayOrder: c.displayOrder, status: CourtStatus.ACTIVE },
      create: {
        id: c.id,
        venueId: c.venueId,
        name: c.name,
        sportType: 'BADMINTON',
        surfaceType: c.surfaceType,
        isIndoor: true,
        status: CourtStatus.ACTIVE,
        displayOrder: c.displayOrder,
      },
    });
  }

  // Giờ mở cửa (T2-CN, căn lề 30 phút)
  await upsertOperatingHours(bachKhoaVenue.id, '05:30', '22:30');
  await upsertOperatingHours(cauGiayVenue.id, '06:00', '23:00');
  await upsertOperatingHours(thanhXuanVenue.id, '06:00', '22:00');

  // Bảng giá phủ kín 100% giờ mở cửa (hỗ trợ test vắt ranh giới 16:30 - 18:00)
  await replaceVenueBasePriceRules(bachKhoaVenue.id, [
    { dayType: DayType.WEEKDAY, rateType: PriceRateType.NORMAL, startTime: '05:30', endTime: '17:00', hourlyPrice: 80000 },
    { dayType: DayType.WEEKDAY, rateType: PriceRateType.PEAK, startTime: '17:00', endTime: '22:30', hourlyPrice: 120000 },
    { dayType: DayType.WEEKEND, rateType: PriceRateType.NORMAL, startTime: '05:30', endTime: '16:00', hourlyPrice: 100000 },
    { dayType: DayType.WEEKEND, rateType: PriceRateType.PEAK, startTime: '16:00', endTime: '22:30', hourlyPrice: 140000 },
  ]);

  await replaceVenueBasePriceRules(cauGiayVenue.id, [
    { dayType: DayType.WEEKDAY, rateType: PriceRateType.NORMAL, startTime: '06:00', endTime: '17:00', hourlyPrice: 80000 },
    { dayType: DayType.WEEKDAY, rateType: PriceRateType.PEAK, startTime: '17:00', endTime: '23:00', hourlyPrice: 120000 },
    { dayType: DayType.WEEKEND, rateType: PriceRateType.NORMAL, startTime: '06:00', endTime: '17:00', hourlyPrice: 100000 },
    { dayType: DayType.WEEKEND, rateType: PriceRateType.PEAK, startTime: '17:00', endTime: '23:00', hourlyPrice: 140000 },
  ]);

  await replaceVenueBasePriceRules(thanhXuanVenue.id, [
    { dayType: DayType.WEEKDAY, rateType: PriceRateType.NORMAL, startTime: '06:00', endTime: '17:00', hourlyPrice: 70000 },
    { dayType: DayType.WEEKDAY, rateType: PriceRateType.PEAK, startTime: '17:00', endTime: '22:00', hourlyPrice: 110000 },
    { dayType: DayType.WEEKEND, rateType: PriceRateType.NORMAL, startTime: '06:00', endTime: '17:00', hourlyPrice: 90000 },
    { dayType: DayType.WEEKEND, rateType: PriceRateType.PEAK, startTime: '17:00', endTime: '22:00', hourlyPrice: 130000 },
  ]);

  // ==========================================================================
  // 3. ĐƠN ĐẶT MẪU, KÈO GHÉP & BẢN GHI NO-SHOW
  // ==========================================================================
  const tomorrowStr = getHanoiDateString(1);
  const yesterdayStr = getHanoiDateString(-1);
  const threeDaysAgoStr = getHanoiDateString(-3);
  const sevenDaysAgoStr = getHanoiDateString(-7);

  // Đơn 1: CONFIRMED cho ngày mai tại Bách Khoa Badminton (16:30-18:00 — vắt qua ranh giới 17:00)
  const tomorrowWeekend = isWeekendDate(tomorrowStr);
  const confirmedBooking = await seedBookingWithSlots({
    bookingCode: 'SS-SEED-CONFIRMED-01',
    playerId: player1.id,
    venueId: bachKhoaVenue.id,
    courtId: SEED_IDS.courts.bk1,
    playDateStr: tomorrowStr,
    slots: [
      {
        start: '16:30',
        end: '17:00',
        rateType: tomorrowWeekend ? PriceRateType.PEAK : PriceRateType.NORMAL,
        slotPrice: tomorrowWeekend ? 70000 : 40000,
      },
      {
        start: '17:00',
        end: '17:30',
        rateType: PriceRateType.PEAK,
        slotPrice: tomorrowWeekend ? 70000 : 60000,
      },
      {
        start: '17:30',
        end: '18:00',
        rateType: PriceRateType.PEAK,
        slotPrice: tomorrowWeekend ? 70000 : 60000,
      },
    ],
    status: BookingStatus.CONFIRMED,
    paymentStatus: PaymentStatus.UNPAID,
    isActiveSlots: true,
    playerNote: 'Nhờ bật đèn sớm 5 phút trước giờ chơi.',
    submittedAt: new Date(),
    confirmedAt: new Date(),
    histories: [
      {
        fromStatus: null,
        toStatus: BookingStatus.HOLD,
        actorId: player1.id,
        actorType: HistoryActorType.PLAYER,
        reason: 'Khởi tạo giữ chỗ tạm',
      },
      {
        fromStatus: BookingStatus.HOLD,
        toStatus: BookingStatus.CONFIRMED,
        actorId: player1.id,
        actorType: HistoryActorType.PLAYER,
        reason: 'Tự động xác nhận (auto_confirm = true)',
      },
    ],
  });

  // MatchPost OPEN gắn với đơn CONFIRMED ngày mai + 1 MatchRequest PENDING
  const matchPost = await prisma.matchPost.upsert({
    where: { id: SEED_IDS.matchPosts.bkTomorrow },
    update: {
      status: MatchStatus.OPEN,
      neededPlayers: 2,
      skillLevel: SkillLevel.INTERMEDIATE,
    },
    create: {
      id: SEED_IDS.matchPosts.bkTomorrow,
      bookingId: confirmedBooking.id,
      hostUserId: player1.id,
      venueId: bachKhoaVenue.id,
      courtId: SEED_IDS.courts.bk1,
      playDate: confirmedBooking.playDate,
      startTime: confirmedBooking.startTime,
      endTime: confirmedBooking.endTime,
      playStartAt: confirmedBooking.playStartAt,
      neededPlayers: 2,
      currentJoined: 0,
      skillLevel: SkillLevel.INTERMEDIATE,
      costPerPlayer: 45000,
      description:
        'Thiếu 2 bạn đánh trình độ Trung bình - Khá tại Bách Khoa Badminton, chia tiền sân và cầu trực tiếp tại sân.',
      status: MatchStatus.OPEN,
    },
  });

  await prisma.matchRequest.upsert({
    where: {
      matchPostId_requesterId: {
        matchPostId: matchPost.id,
        requesterId: player2.id,
      },
    },
    update: {},
    create: {
      matchPostId: matchPost.id,
      requesterId: player2.id,
      requesterSkillLevel: SkillLevel.INTERMEDIATE,
      message: 'Chào bạn, mình đánh trình độ Trung bình đều tay, cho mình xin 1 slot giao lưu nhé!',
      status: MatchRequestStatus.PENDING,
    },
  });

  // Đơn 2: COMPLETED (PAID_AT_VENUE) ngày hôm qua tại Bách Khoa Badminton (Sân 2, 18:00-19:30)
  const yesterdayWeekend = isWeekendDate(yesterdayStr);
  const yesterdaySlotPrice = yesterdayWeekend ? 70000 : 60000;
  await seedBookingWithSlots({
    bookingCode: 'SS-SEED-COMPLETED-01',
    playerId: player1.id,
    venueId: bachKhoaVenue.id,
    courtId: SEED_IDS.courts.bk2,
    playDateStr: yesterdayStr,
    slots: [
      { start: '18:00', end: '18:30', rateType: PriceRateType.PEAK, slotPrice: yesterdaySlotPrice },
      { start: '18:30', end: '19:00', rateType: PriceRateType.PEAK, slotPrice: yesterdaySlotPrice },
      { start: '19:00', end: '19:30', rateType: PriceRateType.PEAK, slotPrice: yesterdaySlotPrice },
    ],
    status: BookingStatus.COMPLETED,
    paymentStatus: PaymentStatus.PAID_AT_VENUE,
    isActiveSlots: true,
    submittedAt: toHanoiTimestamp(yesterdayStr, '10:00'),
    confirmedAt: toHanoiTimestamp(yesterdayStr, '10:00'),
    completedAt: toHanoiTimestamp(yesterdayStr, '19:35'),
    histories: [
      {
        fromStatus: null,
        toStatus: BookingStatus.HOLD,
        actorId: player1.id,
        actorType: HistoryActorType.PLAYER,
      },
      {
        fromStatus: BookingStatus.HOLD,
        toStatus: BookingStatus.CONFIRMED,
        actorId: player1.id,
        actorType: HistoryActorType.PLAYER,
        reason: 'Tự động xác nhận',
      },
      {
        fromStatus: BookingStatus.CONFIRMED,
        toStatus: BookingStatus.COMPLETED,
        actorId: owner1.id,
        actorType: HistoryActorType.OWNER,
        reason: 'Đã thu tiền trực tiếp tại sân',
      },
    ],
  });

  // Đơn 3 & 4: 2 đơn NO_SHOW cho player3 tại Cầu Giấy Arena kèm 2 bản ghi no_show_records
  const noShowBooking1 = await seedBookingWithSlots({
    bookingCode: 'SS-SEED-NOSHOW-01',
    playerId: player3.id,
    venueId: cauGiayVenue.id,
    courtId: SEED_IDS.courts.cgA,
    playDateStr: threeDaysAgoStr,
    slots: [
      { start: '19:00', end: '19:30', rateType: PriceRateType.PEAK, slotPrice: 60000 },
      { start: '19:30', end: '20:00', rateType: PriceRateType.PEAK, slotPrice: 60000 },
    ],
    status: BookingStatus.NO_SHOW,
    paymentStatus: PaymentStatus.UNPAID,
    isActiveSlots: false,
    submittedAt: toHanoiTimestamp(threeDaysAgoStr, '14:00'),
    confirmedAt: toHanoiTimestamp(threeDaysAgoStr, '14:10'),
    histories: [
      { fromStatus: null, toStatus: BookingStatus.HOLD, actorId: player3.id, actorType: HistoryActorType.PLAYER },
      { fromStatus: BookingStatus.HOLD, toStatus: BookingStatus.PENDING_CONFIRMATION, actorId: player3.id, actorType: HistoryActorType.PLAYER },
      { fromStatus: BookingStatus.PENDING_CONFIRMATION, toStatus: BookingStatus.CONFIRMED, actorId: owner2.id, actorType: HistoryActorType.OWNER },
      { fromStatus: BookingStatus.CONFIRMED, toStatus: BookingStatus.NO_SHOW, actorId: owner2.id, actorType: HistoryActorType.OWNER, reason: 'Quá 15 phút không đến sân' },
    ],
  });

  const noShowBooking2 = await seedBookingWithSlots({
    bookingCode: 'SS-SEED-NOSHOW-02',
    playerId: player3.id,
    venueId: cauGiayVenue.id,
    courtId: SEED_IDS.courts.cgA,
    playDateStr: sevenDaysAgoStr,
    slots: [
      { start: '20:00', end: '20:30', rateType: PriceRateType.PEAK, slotPrice: 60000 },
      { start: '20:30', end: '21:00', rateType: PriceRateType.PEAK, slotPrice: 60000 },
    ],
    status: BookingStatus.NO_SHOW,
    paymentStatus: PaymentStatus.UNPAID,
    isActiveSlots: false,
    submittedAt: toHanoiTimestamp(sevenDaysAgoStr, '15:00'),
    confirmedAt: toHanoiTimestamp(sevenDaysAgoStr, '15:08'),
    histories: [
      { fromStatus: null, toStatus: BookingStatus.HOLD, actorId: player3.id, actorType: HistoryActorType.PLAYER },
      { fromStatus: BookingStatus.HOLD, toStatus: BookingStatus.PENDING_CONFIRMATION, actorId: player3.id, actorType: HistoryActorType.PLAYER },
      { fromStatus: BookingStatus.PENDING_CONFIRMATION, toStatus: BookingStatus.CONFIRMED, actorId: owner2.id, actorType: HistoryActorType.OWNER },
      { fromStatus: BookingStatus.CONFIRMED, toStatus: BookingStatus.NO_SHOW, actorId: owner2.id, actorType: HistoryActorType.OWNER, reason: 'Khách không đến nhận sân và không liên lạc được' },
    ],
  });

  await prisma.noShowRecord.upsert({
    where: { bookingId: noShowBooking1.id },
    update: {},
    create: {
      userId: player3.id,
      bookingId: noShowBooking1.id,
      venueId: cauGiayVenue.id,
      recordedBy: owner2.id,
      note: 'Quá 15 phút sau giờ bắt đầu chơi không thấy khách đến sân.',
      recordedAt: toHanoiTimestamp(threeDaysAgoStr, '19:20'),
    },
  });

  await prisma.noShowRecord.upsert({
    where: { bookingId: noShowBooking2.id },
    update: {},
    create: {
      userId: player3.id,
      bookingId: noShowBooking2.id,
      venueId: cauGiayVenue.id,
      recordedBy: owner2.id,
      note: 'Đã gọi điện 3 lần nhưng không liên lạc được.',
      recordedAt: toHanoiTimestamp(sevenDaysAgoStr, '20:20'),
    },
  });

  // Đồng bộ chính xác bộ đếm no_show_count của player3 (idempotent)
  const player3NoShowCount = await prisma.noShowRecord.count({
    where: { userId: player3.id },
  });
  await prisma.user.update({
    where: { id: player3.id },
    data: { noShowCount: player3NoShowCount },
  });

  console.log('✅ Seed completed successfully!');
  console.log(
    `   Users: 7 | Venues: 3 | Courts: 9 | Bookings: 4 | MatchPosts: 1 (OPEN) | NoShowRecords (player3): ${player3NoShowCount}`,
  );
}

main()
  .catch((error) => {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
