/**
 * GameJam yıllığı: Balıkesir Teknokent "Oyun Geliştirme Kampı + GameJam" etkinliklerinin
 * kamuya açık kaynaklardaki bilgileri. Bilgiler kaynakta yazdığı biçimde aktarılır;
 * kaynakta bulunmayan alanlar boş bırakılır (uydurma veri yok).
 * Fotoğraflar CSP gereği /public/arsiv/<yıl>/ altında barındırılır.
 */
export type ArchivePhoto = { src: string; alt: string; credit: string };
export type ArchiveWinner = { rank: 1 | 2 | 3; team: string; members?: string[]; note?: string };
export type ArchiveTraining = { topic: string; who?: string; date?: string };
export type ArchiveSource = { label: string; url: string };
export type ArchiveYear = {
  year: number;
  title: string;
  edition: string;
  dates?: string;
  place?: string;
  summary: string;
  stats: { label: string; value: string }[];
  instructors: { name: string; org?: string }[];
  trainings: ArchiveTraining[];
  jury: string[];
  winners: ArchiveWinner[];
  photos: ArchivePhoto[];
  sources: ArchiveSource[];
  missing: string[];
};

const BAUNTEK = "Balıkesir Teknokent";
const BAUN = "Balıkesir Üniversitesi";

export const ARCHIVE: ArchiveYear[] = [
  {
    year: 2026,
    title: "Oyun Geliştirme Kampı + GameJam",
    edition: "3. dönem",
    summary:
      "Üçüncü dönemin eğitmen, jüri ve kazanan bilgileri henüz yayınlanmış bir kaynakta bulunamadı. Bilgiler yayınlandığında bu sayfaya eklenecek.",
    stats: [],
    instructors: [],
    trainings: [],
    jury: [],
    winners: [],
    photos: [],
    sources: [],
    missing: ["Tarihler", "Eğitmenler", "Jüri", "Kazanan takımlar", "Fotoğraflar"],
  },
  {
    year: 2025,
    title: "Oyun Geliştirme Kampı + GAMEJAM II",
    edition: "2. dönem",
    dates: "29 Kasım – 14 Aralık 2025",
    place: "Balıkesir Teknokent Ön Kuluçka Merkezi",
    summary:
      "Ücretsiz eğitim kampının ardından 16 yazılımcı ve 8 tasarımcı, 2 yazılımcı + 1 tasarımcıdan oluşan takımlarla oyun geliştirdi. Takımlar Demo Day'de projelerini jüriye sundu; ilk üç takım ödüllendirildi.",
    stats: [
      { label: "Yazılımcı", value: "16" },
      { label: "Tasarımcı", value: "8" },
      { label: "Takım yapısı", value: "2 + 1" },
      { label: "Ödüllü takım", value: "3" },
    ],
    instructors: [
      { name: "Nevfel Emre ÇİÇEK", org: "Uzman Oyun Geliştirici" },
      { name: "Elbruz Nart ŞURUH", org: "2KeK Games" },
      { name: "Prof. Dr. Serdar YILMAZ", org: "Güzel Sanatlar Fakültesi Grafik Sanatlar Bölümü" },
      { name: "Zeynep YAVUZ", org: "Matrotek Akademi" },
      { name: "Doç. Dr. Hüseyin GÜNEŞ", org: "2KeK Games" },
      { name: "Birkan BEYAZ", org: "Beyazay Games" },
      { name: "Doç. Dr. Sabri BIÇAKÇI", org: "2KeK Games" },
    ],
    trainings: [
      { topic: "Unity ve Visual Studio kurulumu, Git, temel Unity ile oyun geliştirme", who: "Nevfel Emre ÇİÇEK", date: "29 Kasım" },
      { topic: "Unity ile örnek oyun", who: "Nevfel Emre ÇİÇEK", date: "30 Kasım" },
      { topic: "Sanatçı gözüyle oyunlar", who: "Prof. Dr. Serdar YILMAZ" },
      { topic: "İleri Unity özellikleri", who: "Elbruz Nart ŞURUH", date: "6 Aralık" },
      { topic: "Unity ile örnek oyun", who: "Elbruz Nart ŞURUH", date: "7 Aralık" },
      { topic: "Blender eğitimi", who: "Zeynep YAVUZ", date: "7 Aralık" },
      { topic: "Oyun geliştirmede yapay zekâ araçları", who: "Doç. Dr. Hüseyin GÜNEŞ" },
      { topic: "Oyun yayınlama ve reklam", who: "Birkan BEYAZ" },
      { topic: "Oyun yatırımcıları ve fonlar", who: "Doç. Dr. Sabri BIÇAKÇI" },
      { topic: "Takımlarla oyun geliştirme ve mentorluk", date: "13–14 Aralık" },
    ],
    jury: [],
    winners: [
      { rank: 1, team: "GirlBoost", members: ["Beyza Nur Atılmış"], note: "Takımın Grafik Sanatlar Bölümü üyesi" },
      { rank: 2, team: "Souls Fedaileri", members: ["Alihan Kapısız"], note: "Takımın Resim Bölümü üyesi" },
      { rank: 3, team: "Düşbaz Game", members: ["Yüsra Nejan Sandıkcı"], note: "Takımın Grafik Sanatlar Bölümü üyesi" },
    ],
    photos: [
      { src: "/arsiv/2025/afis.jpg", alt: "GAMEJAM II etkinlik afişi", credit: BAUNTEK },
      { src: "/arsiv/2025/egitmenler.jpg", alt: "GAMEJAM II eğitmenleri", credit: BAUNTEK },
      { src: "/arsiv/2025/demo-day-1.jpeg", alt: "Demo Day'den bir kare", credit: BAUN },
      { src: "/arsiv/2025/demo-day-2.jpeg", alt: "Demo Day'den bir kare", credit: BAUN },
      { src: "/arsiv/2025/demo-day-3.jpeg", alt: "Demo Day'den bir kare", credit: BAUN },
      { src: "/arsiv/2025/demo-day-4.jpeg", alt: "Demo Day'den bir kare", credit: BAUN },
      { src: "/arsiv/2025/demo-day-5.jpeg", alt: "Demo Day'den bir kare", credit: BAUN },
      { src: "/arsiv/2025/demo-day-6.jpeg", alt: "GAMEJAM II kupası", credit: BAUN },
      { src: "/arsiv/2025/demo-day-7.jpg", alt: "Demo Day'den bir kare", credit: BAUN },
      { src: "/arsiv/2025/demo-day-8.jpg", alt: "Demo Day afişi", credit: BAUN },
    ],
    sources: [
      { label: "BAÜNTEK etkinlik sayfası", url: "https://www.bauntek.com.tr/bauntek/oyun_gelistirme_kampi_gamejam_2025" },
      { label: "BAÜN Grafik Sanatlar Bölümü haberi", url: "https://grafiksanat.balikesir.edu.tr/en/news/we-are-proud-of-all-our-department-students-who-participated-in-the-game-jam-we-congratulate-our-department-students-who-achieved-first-and-third-place-202512181112" },
      { label: "BAÜN haberi", url: "https://balikesir.edu.tr/haberler/baunlu-genc-oyun-gelistiriciler-projelerini-balikesir-teknokentte-sergiledi-202512171248" },
    ],
    missing: ["Jüri üyeleri", "Kazanan takımların tüm üyeleri", "Oyun adları"],
  },
  {
    year: 2024,
    title: "Oyun Geliştirme Kampı + GameJam",
    edition: "1. dönem",
    dates: "Aralık 2024",
    place: "Balıkesir Teknokent",
    summary:
      "Bir ay süren oyun geliştirme kampının ardından Mühendislik, Güzel Sanatlar ve Necatibey Eğitim fakülteleri ile Meslek Yüksekokulu'ndan 24 öğrenci, 8 takım halinde oyun geliştirdi. Ödül töreninde ilk üç takım ödüllendirildi.",
    stats: [
      { label: "Öğrenci", value: "24" },
      { label: "Takım", value: "8" },
      { label: "Kamp süresi", value: "1 ay" },
      { label: "Ödüllü takım", value: "3" },
    ],
    instructors: [
      { name: "Prof. Dr. Serdar Yılmaz" },
      { name: "Doç. Dr. Sabri Bıçakçı" },
      { name: "Doç. Dr. Hüseyin Güneş" },
      { name: "Birkan Beyaz" },
      { name: "Elbruz Nart Şuruh" },
      { name: "Nevfel Emre Çiçek" },
    ],
    trainings: [],
    jury: ["Prof. Dr. Serdar YILMAZ", "Doç. Dr. Sabri BIÇAKÇI", "Doç. Dr. Hüseyin GÜNEŞ", "Birkan BEYAZ", "Elbruz Nart ŞURUH"],
    winners: [
      { rank: 1, team: "Trinova", members: ["Burak Aydın", "Fahri Gündüz", "İrem Zülfinaz İlden"] },
      { rank: 2, team: "Se7en", members: ["Betül Kızılkaya", "Barış Doğan", "Rabia Gülşah Gültaş"] },
      { rank: 3, team: "Taxi Drivers", members: ["Abdülkadir Ustasaraç", "Melih Başdemir", "Uğur Veysel Katırcı"] },
    ],
    photos: [],
    sources: [
      { label: "BAÜNTEK ödül töreni haberi", url: "https://www.bauntek.com.tr/bauntek/haber/347" },
      { label: "Balıkesir Birlik Gazetesi", url: "https://balikesirbirlikgazetesi.com/bilim-ve-teknoloji/balikesir-teknokent-te-gamejam-2024-heyecani-146618.html" },
    ],
    missing: ["Eğitim programı", "Oyun adları", "Etkinlik fotoğrafları"],
  },
];

export function archiveYear(y: number) {
  return ARCHIVE.find((a) => a.year === y);
}
