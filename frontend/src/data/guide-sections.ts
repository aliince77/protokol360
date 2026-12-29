export interface GuideImage {
  path: string;
  caption?: string;
}

export interface GuideSection {
  id: string;
  badge: string;
  title: string;
  summary: string;
  roles: string[];
  steps: string[];
  tips: string[];
  /**
   * `frontend/public/guide/` altındaki ekran görüntüsü yolları.
   */
  imagePath?: string;
  imageCaption?: string;
  images?: GuideImage[];
}

export const GUIDE_LAST_UPDATED = "29 Aralık 2026";
export const GUIDE_VERSION = "v1.5";

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    id: "baslarken-roller",
    badge: "1. Başlarken",
    title: "Genel Bakış ve Yetki Rolleri",
    summary:
      "Protokol360; Kaymakamlık, Valilik, Belediye ve kurumsal yönetim birimlerinin günlük iş akışlarını kurum içi tam veri izolasyonu ile tek merkezde toplar.",
    roles: [
      "Sistem Yöneticisi",
      "Kurum Yöneticisi",
      "Kurum Sistem Admini",
      "Özel Kalem",
      "Personel",
      "Görüntüleyici",
    ],
    steps: [
      "Kurumunuz adına ön sayfadan (Kurum / Firma / Bireysel) başvuru yapıldıktan sonra Sistem Yöneticisi onayıyla giriş bilgileriniz e-posta ile iletilir.",
      "Kurum Yöneticisi, Kurum Sistem Admini ve Özel Kalem rolleri; toplantı, ziyaret, rehber, çağrı, görev ve not kayıtlarını oluşturup yönetebilir.",
      "Personel rolü kendisine atanan görevlerde kabul ve ilerleme güncellemesi yapabilir; kurum içi mesajlaşma ve not/hatırlatma özelliklerini kullanabilir.",
      "Görüntüleyici rolü kurum programını ve özetleri salt okunur olarak takip eder.",
    ],
    tips: [
      "Her kurumun verisi yalnızca kendi kurum kullanıcılarına görünür; kurumlar arası veri geçişi kapalıdır.",
      "Kullanıcı hesapları silinmek yerine güvenli şekilde pasife alınır; böylece geçmiş işlem ve denetim kayıtları korunur.",
    ],
    images: [
      { path: "/guide/Users.png", caption: "Kurum içi kullanıcı listesi ve rol dağılımı" },
      { path: "/guide/User_options.png", caption: "Kullanıcı yetkilendirme ve hesap seçenekleri" },
      { path: "/guide/Reports.png", caption: "Yetkili roller için denetim ve analiz raporları" },
    ],
  },
  {
    id: "yonetim-merkezi",
    badge: "2. Ana Sayfa",
    title: "Yönetim Merkezi, Pin Bar ve Sürükle-Bırak Kartlar",
    summary:
      "Ana sayfa; en üstte kalıcı Sabitlenenler (Pin) Şeridi, sıradaki toplantı geri sayımı, günün hatırlatmaları ve sürükleyerek sıralayabileceğiniz modül kartlarından oluşur.",
    roles: ["Tüm Roller"],
    steps: [
      "Sabitlenenler (Pin) Şeridi: En üstte yer alan indigo renkli alana '+ Sabitle' butonuyla veya kart satırlarındaki 📌 ikonuna basarak düzenli toplantı, not, görev ve ziyaretleri sabitleyebilirsiniz. Siz '×' ile kaldırıncaya kadar orada kalır; sürükleyerek sırasını değiştirebilirsiniz.",
      "Kart Sıralama: Toplantı & Etkinlik, Görevler, Notlar ve Hatırlatmalar ve Ziyaret & Misafirler kartlarını başlık solundaki tutma simgesinden sürükleyip bırakarak kendi ekran düzeninizi kaydedebilirsiniz.",
      "Modül Gizleme/Açma: Ayarlar → Ana Sayfa Modül Tercihleri bölümünden kullanmadığınız kartları veya Pin Bar'ı kapatabilirsiniz.",
      "Canlı Güncelleme: Başka bir cihazdan (ör. Özel Kalem veya mobil) yeni kayıt girildiğinde sağ üstte canlı bildirim kartı belirir, zil ikonu parlar ve ana sayfa listeleri sayfa yenilemeden güncellenir.",
    ],
    tips: [
      "Üst barda anlık dijital saat ve gün bilgisi her zaman görünür.",
      "Kartlardaki herhangi bir toplantı, görev veya not başlığına tıklayarak doğrudan düzenleme penceresini açabilirsiniz.",
    ],
    images: [
      { path: "/guide/Main_DashBoard_1.png", caption: "Yönetim Merkezi — Pin Bar, geri sayım ve ana modül kartları" },
      { path: "/guide/Main_DashBoard_2.png", caption: "Yönetim Merkezi — Sürükle-bırak kart düzeni ve alt modüller" },
    ],
  },
  {
    id: "ajanda",
    badge: "3. Planlama",
    title: "Canlı Ajanda Takvimi",
    summary:
      "Sağ panelde yer alan Ajanda; toplantıları, hatırlatmaları, görev son tarihlerini ve planlanan ziyaretleri renkli işaretlerle tek takvimde birleştirir.",
    roles: ["Tüm Roller (Ekleme: Yetkili Roller)"],
    steps: [
      "Üstteki 'Bugün / Bu Hafta / Bu Ay' sekmeleriyle görünüm aralığını değiştirin.",
      "Takvimde bir güne tıkladığınızda alt kısımda o güne ait tüm program kronolojik olarak listelenir.",
      "'+ Ekle' menüsünden seçili gün için doğrudan Toplantı / Etkinlik, Ziyaret / Misafir, Görev veya Not / Hatırlatma oluşturabilirsiniz.",
    ],
    tips: [
      "Takvim noktaları türe göre ayrılır: Turkuaz (Toplantı/Etkinlik), Kehribar (Not/Hatırlatma), Gri (Görev), Mor/İndigo (Ziyaret/Misafir).",
    ],
    images: [
      { path: "/guide/Agenda.png", caption: "Canlı Ajanda takvimi ve hızlı kayıt ekleme" },
    ],
  },
  {
    id: "toplanti-etkinlik",
    badge: "4. Planlama",
    title: "Toplantı & Etkinlik Yönetimi",
    summary:
      "Resmi toplantıları ve tören/davet/ziyaret gibi etkinlikleri katılımcı listesiyle planlayın, bitiş süresi geçince otomatik tamamlanmasını izleyin.",
    roles: ["Kurum Yöneticisi", "Kurum Sistem Admini", "Özel Kalem"],
    steps: [
      "Sol menüden Toplantı & Etkinlik ekranına girip 'Yeni Kayıt' ile Toplantı veya Etkinlik/Program türünü seçin.",
      "Katılımcı bölümünde tek tek kişi arayabilir veya 'Kategoriye Göre Toplu Ekle' kutusundan kategori adını yazarak tüm grubu (ör. Mütevelli Heyeti) tek tıkla ekleyebilirsiniz.",
      "Yeni kişi gerekiyorsa modal içindeki 'Yeni Kişi Ekle' ile rehbere kaydedip anında katılımcı yapabilirsiniz.",
      "Bitiş saati geçen kayıtlar gün sonunda otomatik olarak 'Tamamlandı' sekmesine ayrılır; gün boyunca ana ekranda görünmeye devam eder.",
    ],
    tips: [
      "Yeni toplantı veya etkinlik eklendiğinde kurumdaki diğer aktif kullanıcılara zil bildirimi ve Web Push gider.",
      "Toplantı başlamadan son 60 dakika içinde yaklaşan toplantı hatırlatma bildirimi otomatik üretilir.",
    ],
    images: [
      { path: "/guide/Meetings-Events.png", caption: "Toplantı & Etkinlik listesi ve katılımcı yönetimi" },
    ],
  },
  {
    id: "ziyaret-misafir",
    badge: "5. Planlama",
    title: "Ziyaret & Misafir Takibi",
    summary:
      "Toplantı ve etkinliklerden bağımsız olarak makama gelen misafirleri ve yöneticinin yaptığı dış ziyaretleri ayrı bir akışta takip edin.",
    roles: ["Kurum Yöneticisi", "Kurum Sistem Admini", "Özel Kalem"],
    steps: [
      "Sol menüden 'Ziyaret & Misafir' sayfasını açın veya Ajanda'daki '+ Ekle → Ziyaret / Misafir Ekle' seçeneğini kullanın.",
      "'Gelen Misafir' (makama gelen kişi/heyet) veya 'Yapılan Ziyaret' (gidilen kurum, mahalle, hane, şehit/gazi ailesi) türünü seçin.",
      "İsteğe bağlı olarak Rehber'den hızlı kişi seçebilir, heyet kişi sayısını, yer/adresi ve ziyaret konusunu kaydedebilirsiniz.",
      "Ziyaret tamamlandığında tek tıkla ✓ (Gerçekleşti) olarak işaretleyin veya Excel/CSV/Yazdır çıktısı alın.",
    ],
    tips: [
      "Not ve Hatırlatmalar üzerindeki 'Çevir' butonunu kullanarak bir notu doğrudan Gelen Misafir veya Yapılan Ziyaret kaydına da dönüştürebilirsiniz.",
    ],
    images: [
      { path: "/guide/Vizits_Guests.png", caption: "Gelen Misafir ve Yapılan Ziyaret takip ekranı" },
    ],
  },
  {
    id: "notlar-hatirlatmalar",
    badge: "6. Planlama",
    title: "Notlar ve Hatırlatmalar",
    summary:
      "Günlük makam notlarını, acil hatırlatmaları ve brifing maddelerini takip edin; tek tıkla toplantı, etkinlik veya ziyarete dönüştürün.",
    roles: ["Tüm Kurum Kullanıcıları"],
    steps: [
      "Not/Hatırlatma eklerken içerik alanı zorunlu değildir; yalnızca başlık yazarak hızlıca kayıt açabilirsiniz. Saat seçilmezse varsayılan olarak günün mesai sonuna (18:00) ayarlanır.",
      "Önemli notları 'Sabitli' veya 'ACİL' olarak işaretleyebilirsiniz. Acil notlarda tüm kurum yöneticilerine anında uyarı düşer.",
      "'Çevir' ikonu ile herhangi bir notu takvim/saat belirleyerek Toplantı, Etkinlik, Gelen Misafir veya Yapılan Ziyaret kaydına aktarabilirsiniz.",
      "Gereği yapıldığında ✓ butonuna basarak isteğe bağlı sonuç notuyla arşive kaldırın.",
    ],
    tips: [
      "Ana sayfadaki 'Notlar ve Hatırlatmalar' kartında başlıklar tam genişlikte 2 satıra kadar okunur ve her satır hafif renk tonlarıyla ayrılır.",
    ],
    images: [
      { path: "/guide/Notes-Reminders.png", caption: "Notlar, acil hatırlatmalar ve tek tıkla programa dönüştürme" },
    ],
  },
  {
    id: "gorev-ve-mesaj",
    badge: "7. İşbirliği",
    title: "Görev Takibi ve Kurum İçi Mesajlaşma",
    summary:
      "Personellere görev atayın, kabul ve ilerleme yüzdelerini izleyin; kurum içi birebir veya ortak kanaldan anlık mesajlaşın.",
    roles: ["Görev Atama: Yetkili Roller", "Mesajlaşma & Güncelleme: Tüm Roller"],
    steps: [
      "Görevler ekranından sorumlu personel, öncelik ve son tarih seçerek görev oluşturun. Personel görevi kabul ettiğinde tarih/saat damgasıyla bildirim alırsınız.",
      "Görev yorum akışı üzerinden yüzde ilerleme (%0–100) ve durum açıklamaları paylaşılır.",
      "Kurum İçi Mesaj ekranında 'Tüm Kurum (Ortak Kanal)' veya kişi bazlı özel sohbet açabilirsiniz. Sık kullanılan mesajları 'Hazır Mesajlarım' olarak kaydedip tek tıkla gönderebilirsiniz.",
      "Acil durumlarda 'Acil' işaretiyle mesajı öne çıkarın; yeni mesaj sayısı sol menüde rozet olarak görünür.",
    ],
    tips: [
      "Mesajlaşma ekranı Koyu Modda göz yormayan koyu yeşil/lacivert sohbet temasıyla uyumludur.",
    ],
    images: [
      { path: "/guide/Tasks.png", caption: "Görev atama, öncelik ve yüzde ilerleme takibi" },
      { path: "/guide/Messaging_in_Corp.png", caption: "Kurum içi anlık mesajlaşma ve hazır şablonlar" },
    ],
  },
  {
    id: "rehber-ve-aramalar",
    badge: "8. İletişim",
    title: "Kurumsal Rehber ve Arama Trafiği",
    summary:
      "Türkçe karakter uyumlu akıllı rehber araması, Excel/CSV sütun eşleştirmeli toplu aktarım ve geri dönüş bekleyen çağrı takibi.",
    roles: ["Yönetim/Dışa Aktarım: Yetkili Roller", "Görüntüleme: Tüm Roller"],
    steps: [
      "Rehber sayfasında ad, ünvan, kurum, kategori veya telefon numarasına göre anlık arama yapın; sık arananları ⭐ ile favorileyin.",
      "Toplu yükleme için 'Yükle' butonundan şablon indirip kendi Excel/CSV dosyanızın sütunlarını eşleştirerek tek seferde içe aktarın.",
      "Aramalar ekranında gelen, giden, cevapsız ve 'Geri Aranacak' çağrıları kaydedin. Geri aranacak sayısı sol menüde rozet olarak gösterilir.",
    ],
    tips: [
      "Veri güvenliği gereği rehberin toplu Excel/CSV/Yazdır dışa aktarımı yalnızca yetkili yöneticilere açıktır ve her dışa aktarım Denetim Kayıtlarına (AuditLog) işlenir.",
    ],
    images: [
      { path: "/guide/Contacts.png", caption: "Kurumsal Rehber, kategori ve Excel/CSV aktarımı" },
      { path: "/guide/Calls.png", caption: "Arama trafiği ve geri aranacaklar listesi" },
    ],
  },
  {
    id: "mobil-pwa-bildirim",
    badge: "9. Mobil & Bildirim",
    title: "Telefona Uygulama Gibi Kurulum (PWA) ve Bildirimler",
    summary:
      "Protokol360'ı iPhone ve Android telefonlarınıza uygulama mağazasına gerek duymadan kurabilir, arka planda anlık Web Push bildirimi alabilirsiniz.",
    roles: ["Tüm Roller"],
    steps: [
      "iPhone (Safari): Sol menü altındaki 'Telefona Uygulama Gibi Ekle' rehberini izleyin → Paylaş simgesi → 'Ana Ekrana Ekle'. Bildirimlerin çalışması için uygulamayı mutlaka ana ekrana eklenen ikondan açın.",
      "Android (Chrome): Sağ üst '⋮' menüsünden 'Uygulamayı yükle' seçeneğine dokunun.",
      "Uygulama içinden sağ üstteki Zil simgesine dokunup 'Bildirimleri Aç' iznini verin. Okunmamış bildirim sayısı uygulama ikonunda rozet olarak gösterilir.",
      "Yanlışlıkla reddedildiyse Zil menüsündeki kırmızı 'Tarayıcıdan Engelli?' yazısına tıklayarak cihazınıza özel açma adımlarını görebilirsiniz.",
    ],
    tips: [
      "Mobilde internet geçici olarak kopsa veya telefon uykudan uyansa bile oturumunuz gereksiz yere kapatılmaz.",
    ],
    images: [
      { path: "/guide/Push_Notifications.png", caption: "Canlı bildirim menüsü ve Web Push izin yönetimi" },
    ],
  },
  {
    id: "guvenlik-tema-destek",
    badge: "10. Güvenlik & Destek",
    title: "2FA Güvenlik, Temalar ve Geri Bildirim",
    summary:
      "İki aşamalı doğrulama (Authenticator / E-posta OTP), 5 renk teması ve ekran görüntülü istek/öneri/şikayet bildirimi.",
    roles: ["Tüm Roller"],
    steps: [
      "İki Aşamalı Doğrulama: Ayarlar ekranından QR kod ile Authenticator (2FA) veya yedek E-posta OTP etkinleştirebilirsiniz.",
      "Tema Seçimi: Sağ üstteki Palet ikonundan Açık, Koyu (Dark Mode), Okyanus, Zümrüt veya Kehribar temalarından dilediğinizi seçin.",
      "Değerlendirme & Destek: Sağ üstteki ⭐ (Değerlendir) butonuna tıklayarak platforma puan verebilir veya 'İstek / Öneri / Şikayet' sekmesinden dosya seçerek ya da Ctrl+V ile ekran görüntüsü yapıştırarak bildirim gönderebilirsiniz.",
    ],
    tips: [
      "Sistem Yöneticisi gönderdiğiniz istek/hata bildirimlerine yanıt yazdığında yanıt doğrudan zil bildirimi ve Web Push olarak size ulaşır.",
    ],
    images: [
      { path: "/guide/Settings_1.png", caption: "Ayarlar — Tema, Ana Sayfa Modül Tercihleri ve Kart Sıralama" },
      { path: "/guide/Settings_2.png", caption: "Ayarlar — 2FA Güvenlik, Kurum Logosu ve Referans İzni" },
      { path: "/guide/User_Profile.png", caption: "Kullanıcı profil bilgileri ve güncelleme ekranı" },
      { path: "/guide/Comments_Claims_Points.png", caption: "Değerlendirme, puanlama ve ekran görüntülü destek bildirimi" },
      { path: "/guide/Help_App_Guide.png", caption: "Uygulama içi Yardım & Kullanım Kılavuzu" },
    ],
  },
];
