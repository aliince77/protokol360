export const APPLICATION_ROLES = [
  "Sistem Yöneticisi",
  "Kurum Yöneticisi",
  "Kurum Sistem Admini",
  "Özel Kalem",
  "Personel",
  "Görüntüleyici",
] as const;

export type ApplicationRole = (typeof APPLICATION_ROLES)[number];

export function isSystemAdminRole(
  role: ApplicationRole | null | undefined
): boolean {
  return role === "Sistem Yöneticisi";
}

export function isInstitutionAdminRole(
  role: ApplicationRole | null | undefined
): boolean {
  return role === "Kurum Yöneticisi" || role === "Kurum Sistem Admini";
}

export function canManageUsersRole(
  role: ApplicationRole | null | undefined
): boolean {
  return isSystemAdminRole(role) || isInstitutionAdminRole(role);
}

export function canManageOperationsRole(
  role: ApplicationRole | null | undefined
): boolean {
  return (
    isSystemAdminRole(role) ||
    isInstitutionAdminRole(role) ||
    role === "Özel Kalem"
  );
}

export interface RoleDetail {
  role: ApplicationRole;
  scope: string;
  summary: string;
  capabilities: string[];
}

export const ROLE_DETAILS: Record<ApplicationRole, RoleDetail> = {
  "Sistem Yöneticisi": {
    role: "Sistem Yöneticisi",
    scope: "Platform Geneli",
    summary:
      "Kurumları oluşturur, üyelik taleplerini onaylar, sistem duyurusu gönderir ve kurum yöneticilerini atar; kurum içi özel verileri görmez.",
    capabilities: [
      "Kurum ekleme, düzenleme, pasifleştirme ve üyelik talebi onaylama",
      "Tüm kurumlara veya seçili kurumlara sistem bildirimi gönderme",
      "Kurum Yöneticisi ve Kurum Sistem Admini hesaplarını yönetme",
    ],
  },
  "Kurum Yöneticisi": {
    role: "Kurum Yöneticisi",
    scope: "Kendi Kurumu (Tam Yetki)",
    summary:
      "Kendi kurumundaki tüm kullanıcıları, rolleri, görevleri, toplantıları, rehberi, logoyu ve kurum raporlarını tam yönetir.",
    capabilities: [
      "Kurum içi kullanıcı ekleme, rol atama, davet gönderme ve pasife alma",
      "Görev, toplantı, ajanda, çağrı, rehber, not ve kurum logosu yönetimi",
      "Kurum içi mesajlaşma ve kurum raporlarını dışa aktarma",
    ],
  },
  "Kurum Sistem Admini": {
    role: "Kurum Sistem Admini",
    scope: "Kendi Kurumu (Tam Yetki)",
    summary:
      "Kurumun teknik sorumlusu olarak kendi kurumu içinde Kurum Yöneticisi ile aynı yönetim haklarına sahiptir.",
    capabilities: [
      "Kurum içi kullanıcı ekleme, düzenleme, rol atama ve davet gönderme",
      "Görev, toplantı, ajanda, çağrı, rehber, not ve kurum logosu yönetimi",
      "Kurum raporlarını görüntüleme ve dışa aktarma",
    ],
  },
  "Özel Kalem": {
    role: "Özel Kalem",
    scope: "Kendi Kurumu (Operasyonel Yönetim)",
    summary:
      "Kurumun günlük operasyonel işlerini yönetir; görev atar, toplantı/ajanda, çağrı, rehber ve resmi notları düzenler.",
    capabilities: [
      "Görev atama, düzenleme, iptal etme ve ilerleme takibi",
      "Toplantı, ajanda, çağrı, rehber ve not/hatırlatma ekleme-düzenleme",
      "Kurum içi mesajlaşma (kullanıcı ve kurum ayarları yetkisi yoktur)",
    ],
  },
  Personel: {
    role: "Personel",
    scope: "Kendi Kurumu (Görev & İletişim)",
    summary:
      "Kendisine atanan görevleri kabul edip % ilerleme ve açıklama paylaşır; kurum içi modülleri görüntüler.",
    capabilities: [
      "Atanan görevleri kabul etme, % ilerleme güncelleme ve tamamlama",
      "Kurum içi özel mesajlaşma ve ortak kanal kullanımı",
      "Toplantı, ajanda, rehber, çağrı ve notları görüntüleme",
    ],
  },
  Görüntüleyici: {
    role: "Görüntüleyici",
    scope: "Kendi Kurumu (Salt Okunur)",
    summary:
      "Kurum içi duyuruları, ajandayı, rehberi ve kendine atanan görevleri salt okunur takip eder; mesajlaşabilir.",
    capabilities: [
      "Kurum içi toplantı, ajanda, rehber ve notları görüntüleme",
      "Kendine atanan görevleri kabul etme ve ilerleme notu yazma",
      "Kurum içi mesajlaşma (yeni kayıt ekleme veya düzenleme yapamaz)",
    ],
  },
};
