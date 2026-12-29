import {Presentation,PresentationFile} from '@oai/artifact-tool';
import fs from 'node:fs/promises';
const p=Presentation.create({slideSize:{width:1280,height:720}});
const C={navy:'#142D46',teal:'#087F82',mint:'#DDF3ED',cream:'#FAF7EF',white:'#FFFFFF',gold:'#F4BE52',ink:'#18334A',muted:'#496376',line:'#D7E2DE',pale:'#EEF4F1',orange:'#D86A38'};
const none={style:'solid',fill:'none',width:0};
function sh(s,g,x,y,w,h,fill,stroke='none',sw=0){return s.shapes.add({geometry:g,position:{left:x,top:y,width:w,height:h},fill,line:{style:'solid',fill:stroke,width:sw}})}
function tx(s,t,x,y,w,h,size=26,color=C.ink,bold=false,align='left'){
 let z=s.shapes.add({geometry:'textbox',name:t.slice(0,36),position:{left:x,top:y,width:w,height:h},fill:'none',line:none});
 z.text=t;z.text.style={typeface:'Arial',fontSize:size+'pt',color,bold,alignment:align,verticalAlignment:'middle',insets:0,autoFit:'none',wrap:'square'};return z;
}
function rect(s,x,y,w,h,f){return sh(s,'rect',x,y,w,h,f)}
function circle(s,x,y,d,f){return sh(s,'ellipse',x,y,d,d,f)}
function notes(s,text,source='RPP Bahasa Indonesia, hlm. 1–7, 11–19; Panduan Guru Bahasa Indonesia VII (2023), hlm. 110–114.'){
 s.speakerNotes.text='Catatan guru\n'+text+'\n\nSumber\n'+source;
}
function base(title,section='PERTEMUAN 1',sub=''){
 let s=p.slides.add();s.background.fill=C.cream;
 rect(s,0,0,12,720,C.teal);
 tx(s,section,60,25,900,28,13,C.teal,true);
 tx(s,title,60,62,1160,65,34,C.navy,true);
 if(sub)tx(s,sub,60,130,1150,40,19,C.muted);
 rect(s,60,665,1160,2,C.line);
 tx(s,'BAHASA INDONESIA  •  KELAS VIII',60,672,700,28,11,C.muted,true);
 tx(s,String(p.slides.items.length).padStart(2,'0'),1150,672,70,28,12,C.teal,true,'right');
 return s;
}
function item(s,n,head,body,x,y,w=530){
 circle(s,x,y+5,42,C.teal);tx(s,String(n),x,y+5,42,42,18,C.white,true,'center');
 tx(s,head,x+58,y,w-58,40,22,C.navy,true);
 tx(s,body,x+58,y+43,w-58,62,18,C.muted);
}
function band(s,t,y=590){rect(s,60,y,1160,54,C.mint);tx(s,t,80,y+4,1120,46,18,C.teal,true)}
function panel(s,x,y,w,h){sh(s,'roundRect',x,y,w,h,C.white,C.line,1)}
function label(s,t,x,y,w){tx(s,t,x,y,w,34,18,C.teal,true)}
function steps(s,arr,x,y,w,gap=68,start=1){arr.forEach((t,i)=>{circle(s,x,y+i*gap,36,C.teal);tx(s,''+(i+start),x,y+i*gap,36,36,15,C.white,true,'center');tx(s,t,x+52,y+i*gap-2,w-52,42,19,C.ink);})}
function coverArt(s){
 // Editable illustration of a coconut drink and a sliced citrus fruit.
 circle(s,775,130,380,C.mint);circle(s,817,170,300,'#B9E4D9');
 sh(s,'roundRect',882,280,165,260,'#FFFFFF',C.teal,5);
 sh(s,'roundRect',893,348,143,179,C.gold);
 rect(s,895,346,139,12,'#F9D98A');
 sh(s,'roundRect',964,208,13,125,C.orange);
 circle(s,1012,256,83,C.teal);circle(s,1019,263,69,'#D6EA70');
 rect(s,1051,266,3,62,C.white);rect(s,1022,295,63,3,C.white);
 sh(s,'roundRect',821,491,260,18,C.navy);
}
{
 let s=p.slides.add();s.background.fill=C.navy;
 rect(s,0,0,13,720,C.gold);
 tx(s,'BAHASA INDONESIA  /  KELAS VIII',65,85,680,38,16,C.gold,true);
 tx(s,'Teks Prosedur',65,192,690,96,46,C.white,true);
 tx(s,'Hal yang Baik bagi Tubuh',65,297,680,55,27,C.mint);
 tx(s,'Menganalisis petunjuk dan menyusun teks prosedur dalam dua pertemuan.',65,386,610,100,22,C.white);
 coverArt(s);notes(s,'Pertemuan 1, 2 menit. Buka dengan menanyakan pengalaman siswa mengikuti petunjuk. Perkenalkan dua kegiatan utama. Materi sumber kelas VII diadaptasi untuk kelas VIII.');
}
{
 let s=base('Tujuan pembelajaran','PERTEMUAN 1','Setelah dua pertemuan, kalian dapat ...');
 item(s,1,'Mengenali isi','Menentukan tujuan dan informasi penting dalam petunjuk.',65,202);
 item(s,2,'Menganalisis struktur','Menemukan bagian teks dan urutan langkah.',655,202);
 item(s,3,'Menelaah bahasa','Mengenali ciri kebahasaan beserta contohnya.',65,382);
 item(s,4,'Menulis dan menyajikan','Menyusun petunjuk yang runtut dan memaparkannya dengan santun.',655,382);
 notes(s,'Pertemuan 1, 3 menit bersama pembukaan. Bacakan tujuan. Ajak siswa menyebutkan satu contoh petunjuk yang pernah digunakan.');
}
{
 let s=base('Apa yang terjadi jika urutan tertukar?','PERTEMUAN 1','Diskusikan bersama teman sebangku');
 panel(s,65,205,550,320);label(s,'Situasi A',90,230,480);
 tx(s,'Aduk gula hingga larut.\nTuangkan air ke gelas.',90,284,490,128,24,C.navy,true);
 panel(s,645,205,570,320);label(s,'Situasi B',670,230,480);
 tx(s,'Tuangkan air ke gelas.\nMasukkan gula, lalu aduk.',670,284,505,128,24,C.navy,true);
 band(s,'Urutan mana lebih mudah diikuti? Jelaskan alasannya.');
 notes(s,'Pertemuan 1, 5 menit. Beri waktu berpikir berpasangan. A tidak menjelaskan kapan gula dan air dimasukkan. B menyebutkan tindakan secara berurutan. Terima alasan lain yang masuk akal.');
}
{
 let s=base('Apa itu teks prosedur?','PERTEMUAN 1','Petunjuk membantu pembaca mencapai suatu tujuan');
 tx(s,'Teks yang berisi langkah-langkah untuk melakukan atau membuat sesuatu secara runtut.',65,207,700,165,29,C.navy,true);
 label(s,'Contoh dalam kehidupan sehari-hari',65,405,700);
 tx(s,'Resep minuman  •  Panduan mencuci tangan  •  Petunjuk penggunaan alat',65,449,690,105,20,C.muted);
 rect(s,820,207,375,340,C.mint);
 ['Tujuan','Langkah','Hasil'].forEach((v,i)=>{rect(s,850,235+i*98,315,66,i===1?C.teal:C.white);tx(s,v,860,237+i*98,295,62,22,i===1?C.white:C.navy,true,'center')});
 notes(s,'Pertemuan 1, 3 menit. Jelaskan bahwa tujuan memberi arah, langkah menunjukkan tindakan, dan hasil yang diharapkan membantu memeriksa urutan.');
}
{
 let s=base('Contoh bacaan · Es Kelapa Jeruk','PERTEMUAN 1','Baca untuk menemukan tujuan dan perlengkapannya');
 panel(s,65,200,680,390);
 label(s,'Pendahuluan dan tujuan',90,222,610);
 tx(s,'Es kelapa jeruk dapat disiapkan sebagai minuman segar. Panduan ini menjelaskan cara membuatnya.',90,262,625,120,23,C.navy);
 label(s,'Alat',90,403,130);tx(s,'Gelas, sendok, alat pemeras jeruk',90,442,625,70,19,C.muted);
 panel(s,770,200,445,390);label(s,'Bahan',795,222,380);
 tx(s,'•  1 buah kelapa muda\n•  2 buah jeruk nipis\n•  Gula pasir secukupnya\n•  Es batu secukupnya',795,270,385,240,21,C.ink);
 notes(s,'Pertemuan 1, 4 menit. Bacakan contoh. Bahan berasal dari contoh RPP; alat dan kalimat pembuka ditambahkan untuk latihan. Kelapa dan jeruk disiapkan orang dewasa bila dipraktikkan. Tidak perlu praktik dengan pisau di kelas.','RPP, hlm. 4 dan 11–12 (contoh Es Kelapa Jeruk).');
}
{
 let s=base('Langkah membuat es kelapa jeruk','PERTEMUAN 1','Baca urutan tindakan berikut');
 steps(s,['Siapkan air dan daging kelapa muda yang sudah dibuka.','Cuci jeruk nipis. Minta orang dewasa membelahnya.','Peras jeruk nipis, lalu campurkan dengan air kelapa.','Tambahkan gula dan aduk hingga larut.'],70,202,1120,83);
 steps(s,['Masukkan es batu dan daging kelapa ke gelas.','Tuangkan campuran air kelapa ke dalam gelas.'],70,534,1120,76,5);
 notes(s,'Pertemuan 1, 3 menit. Bacakan langkah. Tanyakan mengapa gula diaduk sebelum disajikan. Versi ini disederhanakan dari RPP untuk kegiatan membaca.','RPP, hlm. 12, contoh Es Kelapa Jeruk.');
}
{
 let s=base('Struktur teks prosedur','PERTEMUAN 1','Setiap bagian membantu pembaca mengikuti petunjuk');
 item(s,1,'Pendahuluan','Memperkenalkan kegiatan atau manfaatnya.',65,205);
 item(s,2,'Tujuan','Menjelaskan hasil yang ingin dicapai.',655,205);
 item(s,3,'Alat dan bahan','Mencatat perlengkapan jika diperlukan.',65,380);
 item(s,4,'Langkah-langkah','Menjelaskan tindakan secara runtut.',655,380);
 band(s,'Pada contoh tadi, bagian mana yang menjelaskan hasil yang ingin dicapai?');
 notes(s,'Pertemuan 1, 4 menit. Awal tahap identifikasi masalah bersama slide 8–9. Minta siswa menunjuk kalimat pembuka dan tujuan pada slide 5. Pendahuluan dan tujuan dapat muncul dalam satu bagian.');
}
{
 let s=base('Perintah, ajakan, dan larangan','PERTEMUAN 1','Perhatikan fungsi kalimatnya');
 ['Perintah','Ajakan','Larangan'].forEach((v,i)=>{let x=65+i*390;panel(s,x,215,370,300);rect(s,x,215,370,9,[C.teal,C.gold,C.orange][i]);label(s,v,x+22,247,325);tx(s,['Aduk campuran hingga larut.','Mari kita biasakan membawa bekal.','Jangan gunakan alat yang rusak.'][i],x+22,301,325,145,22,C.navy,true);});
 band(s,'Kata apa yang membantu kalian mengenali fungsi setiap kalimat?');
 notes(s,'Pertemuan 1, 3 menit. Perintah memberi instruksi, ajakan mengundang pembaca, larangan mencegah tindakan. Jawaban: aduk, mari, jangan.');
}
{
 let s=base('Pelesapan dan inversi','PERTEMUAN 1','Perhatikan bagian kalimat yang dihilangkan atau didahulukan');
 label(s,'Pelesapan',65,200,480);
 tx(s,'Menghilangkan bagian yang sudah dipahami agar tidak berulang.',65,238,540,88,21,C.navy);
 tx(s,'Ambil nomor antrean, lalu duduk di ruang tunggu.',65,340,540,90,22,C.teal,true);
 tx(s,'Kata “kalian” tidak perlu diulang pada setiap tindakan.',65,440,540,80,18,C.muted);
 label(s,'Inversi',650,200,480);
 tx(s,'Predikat mendahului subjek.',650,238,550,88,21,C.navy);
 tx(s,'Masuklah kalian ke kelas.',650,340,540,70,22,C.teal,true);
 tx(s,'Predikat: masuklah    Subjek: kalian',650,420,550,55,18,C.muted);
 band(s,'Pelesapan membuat kalimat ringkas. Inversi menempatkan predikat di depan subjek.');
 notes(s,'Pertemuan 1, 3 menit. Pada contoh pelesapan, bentuk lengkapnya dapat berupa “Ambil nomor antrean, lalu kalian duduk di ruang tunggu.” Subjek kalian dipahami sebagai pihak yang menerima instruksi. Untuk inversi, bandingkan “Masuklah kalian ke kelas” dengan pola biasa “Kalian masuk ke kelas”.');
}
{
 let s=base('Adverbia memperjelas petunjuk','PERTEMUAN 1','Keterangan menjawab pertanyaan tentang tindakan');
 const a=[['Cara','Aduk secara merata.'],['Waktu','Diamkan selama 5 menit.'],['Tempat','Letakkan gelas di meja.'],['Jumlah','Tambahkan dua sendok gula.']];
 a.forEach(([h,b],i)=>{let x=65+(i%2)*590,y=205+Math.floor(i/2)*172;panel(s,x,y,560,145);label(s,h,x+22,y+15,500);tx(s,b,x+22,y+58,505,60,22,C.navy,true)});
 band(s,'Temukan keterangan yang membuat contoh bacaan lebih terperinci.');
 notes(s,'Pertemuan 1, 15 menit termasuk pengumpulan data. Bagi kelompok dan bagikan LKPD. Siswa membaca ulang slide 5–6, menandai tujuan, struktur, dan unsur bahasa yang benar-benar muncul. Tidak semua jenis harus ada dalam satu teks. Gunakan contoh pada slide untuk melengkapi pengenalan.');
}
{
 let s=base('Diskusi kelompok · Analisis teks','PERTEMUAN 1','Catat jawaban pada LKPD');
 steps(s,['Apa tujuan teks Es Kelapa Jeruk?','Di mana pendahuluan, tujuan, alat dan bahan, serta langkahnya?','Temukan dua contoh kalimat perintah atau keterangan.','Mengapa langkah memeras jeruk perlu mendahului pencampuran?','Apa akibatnya jika satu langkah penting dilewati?'],70,205,1120,73);
 band(s,'Siapkan satu orang untuk menyampaikan hasil diskusi.');
 notes(s,'Pertemuan 1, 15 menit. Tahap pengolahan data. Bagi peran pembaca, pencatat, dan penyaji. Kunci: membuat es kelapa jeruk; struktur ada di slide 5–6; contoh perintah “Cuci jeruk nipis”, “Tambahkan gula”; keterangan “hingga larut”. Jeruk perlu diperas agar airnya bisa dicampurkan. Jawaban dampak bergantung pada langkah yang dipilih.');
}
{
 let s=base('Periksa hasil dan simpulkan','PERTEMUAN 1','Presentasikan hasil kelompok dan dengarkan tanggapan');
 item(s,1,'Buktikan dengan teks','Tunjukkan bagian bacaan yang mendukung jawaban.',65,205);
 item(s,2,'Tanggapi dengan santun','Sampaikan pertanyaan atau saran kepada kelompok lain.',655,205);
 tx(s,'Simpulan kelas',65,395,400,46,23,C.teal,true);
 tx(s,'Teks prosedur memuat tujuan dan langkah yang runtut. Bahasa yang jelas membantu pembaca mengikuti petunjuk.',65,447,1100,85,24,C.navy,true);
 band(s,'Refleksi singkat · Bagian mana yang masih perlu kalian pelajari?');
 notes(s,'Pertemuan 1, 20 menit. Pembuktian 10 menit untuk presentasi dan tanggapan. Penarikan kesimpulan 5 menit bersama kelas. Penutup 5 menit untuk refleksi dan memberi gambaran pertemuan berikutnya. Akhiri sesuai kebiasaan kelas.');
}
{
 let s=base('Ingat kembali teks prosedur','PERTEMUAN 2','Jawab cepat bersama kelas');
 const a=['Apa fungsi teks prosedur?','Sebutkan dua bagian struktur teks.','Kalimat “Jangan gunakan alat yang rusak” termasuk jenis apa?'];
 a.forEach((v,i)=>item(s,i+1,v,'',65,195+i*130,1120));
 band(s,'Hari ini kalian akan merancang dan menyajikan teks prosedur.');
 notes(s,'Pertemuan 2, 10 menit. Pembukaan, presensi, dan ulasan. Kunci: memberi petunjuk melakukan atau membuat sesuatu; misalnya tujuan dan langkah; kalimat larangan. Sampaikan tujuan pertemuan.');
}
{
 let s=base('Pilih kegiatan yang ingin kalian jelaskan','PERTEMUAN 2','Baca contoh singkat lalu pilih topik kelompok');
 const a=['Menyiapkan bekal sehat','Mencuci tangan','Menata perlengkapan sekolah','Membuat poster kebiasaan sehat'];
 a.forEach((v,i)=>{let x=65+(i%2)*590,y=205+Math.floor(i/2)*170;panel(s,x,y,560,145);circle(s,x+20,y+44,48,C.teal);tx(s,''+(i+1),x+20,y+44,48,48,19,C.white,true,'center');tx(s,v,x+85,y+22,450,100,22,C.navy,true)});
 band(s,'Pilih kegiatan yang langkahnya kalian pahami.');
 notes(s,'Pertemuan 2, 5 menit. Tahap pemberian rangsangan. Tunjukkan contoh pada slide 16 secara singkat, lalu kembali ke sini. Minta kelompok mengusulkan topik yang aman dan sesuai pengalaman.');
}
{
 let s=base('Dari topik menjadi rancangan','PERTEMUAN 2','Tentukan arah sebelum menulis');
 steps(s,['Pilih topik dan tentukan tujuan.','Tentukan siapa pembaca atau pendengarnya.','Rancang pendahuluan dan daftar alat atau bahan jika perlu.','Urutkan langkah dan periksa pilihan kata.'],70,214,1120,90);
 band(s,'Diskusikan topik pilihan dan pembaca sasaran kalian.');
 notes(s,'Pertemuan 2, 5 menit. Tahap identifikasi masalah. Bagi kelompok. Minta setiap kelompok menyepakati topik dan menentukan siapa yang akan mengikuti petunjuk.');
}
{
 let s=base('Contoh kerangka · Menata tas sekolah','PERTEMUAN 2','Gunakan sebagai contoh saat mengisi LKPD');
 panel(s,65,205,510,390);label(s,'Tujuan',90,225,450);
 tx(s,'Menyiapkan tas agar perlengkapan sesuai jadwal pelajaran.',90,265,450,105,22,C.navy);
 label(s,'Alat',90,390,450);tx(s,'Tas, buku, alat tulis, dan jadwal pelajaran.',90,429,450,100,20,C.muted);
 panel(s,600,205,615,390);label(s,'Langkah',625,225,560);
 steps(s,['Periksa jadwal pelajaran.','Pilih buku yang diperlukan.','Masukkan buku dan alat tulis ke tas.','Periksa kembali isi tas.'],625,280,560,70);
 notes(s,'Pertemuan 2, 10 menit. Tahap pengumpulan data. Contoh buatan untuk latihan sesuai konsep RPP. Minta siswa mencatat tujuan, perlengkapan, dan langkah topik mereka. Contoh pengembangan pendahuluan: “Menata tas sebelum berangkat membantu kita membawa buku sesuai jadwal.”','RPP, hlm. 14–15, panduan merancang teks. Contoh kerangka dikembangkan untuk presentasi.');
}
{
 let s=base('Tugas kelompok · Tulis teks prosedur','PERTEMUAN 2','Kembangkan kerangka menjadi teks yang mudah diikuti');
 item(s,1,'Tulis pembuka','Cantumkan judul, pengantar singkat, dan tujuan.',65,205);
 item(s,2,'Catat perlengkapan','Sebutkan alat dan bahan jika diperlukan.',655,205);
 item(s,3,'Susun langkah','Gunakan nomor dan kalimat yang jelas.',65,375);
 item(s,4,'Bagi peran','Tentukan pencatat, pemeriksa, dan penyaji.',655,375);
 band(s,'Waktu menulis 20 menit. Semua anggota ikut menyumbang gagasan.');
 notes(s,'Pertemuan 2, 20 menit. Tahap pengolahan data. Pantau keruntutan langkah dan ketepatan bahasa. Bantu kelompok yang kesulitan dengan pertanyaan “Apa yang perlu dilakukan lebih dahulu?”');
}
{
 let s=base('Periksa dan perbaiki teks','PERTEMUAN 2','Gunakan daftar periksa sebelum presentasi');
 const a=['Tujuan mudah dipahami.','Alat dan bahan dicantumkan jika diperlukan.','Langkah berurutan dan tidak ada yang terlewat.','Kalimat jelas dan sesuai dengan pembaca.'];
 a.forEach((v,i)=>{let y=205+i*87;rect(s,70,y+8,38,38,C.mint);tx(s,'✓',70,y+8,38,38,19,C.teal,true,'center');tx(s,v,130,y,1060,55,23,C.navy,true);});
 band(s,'Tukar masukan dengan kelompok lain, lalu revisi teks kalian.');
 notes(s,'Pertemuan 2, 10 menit. Tahap pembuktian. Minta kelompok memeriksa teks sendiri atau bertukar dengan kelompok lain. Beri umpan balik spesifik pada urutan dan pilihan kata.');
}
{
 let s=base('Sajikan hasil kelompok','PERTEMUAN 2','Dengarkan dan beri tanggapan dengan santun');
 steps(s,['Sampaikan judul dan tujuan prosedur.','Jelaskan langkah secara berurutan.','Gunakan suara yang jelas dan bahasa yang santun.','Jawab pertanyaan atau catat saran teman.'],70,205,1120,87);
 band(s,'Tanggapan teman · Bagian mana yang sudah jelas? Apa yang bisa diperbaiki?');
 notes(s,'Pertemuan 2, 10 menit. Tahap pembuktian melalui presentasi. Pilih beberapa kelompok sesuai waktu. Kelompok lain menyerahkan hasil tertulis. Beri kesempatan tanggapan yang spesifik.');
}
{
 let s=base('Apa yang dinilai?','PERTEMUAN 2','Rubrik tugas merancang dan menyajikan');
 const a=[['Tujuan dan perlengkapan','10'],['Kelengkapan kerangka','30'],['Struktur dan kebahasaan','30'],['Penyajian yang jelas dan santun','30']];
 a.forEach(([v,n],i)=>{let y=204+i*88;rect(s,65,y,1150,70,i%2?C.white:C.mint);tx(s,v,90,y+5,900,60,23,C.navy,true);tx(s,n+' poin',1000,y+5,185,60,21,C.teal,true,'right')});
 band(s,'Skor maksimal 100. Perhatikan juga kerja sama selama kegiatan.');
 notes(s,'Pertemuan 2, 5 menit. Bagian penarikan kesimpulan. Jelaskan kriteria penilaian LK 2. Skor di slide adalah skor maksimal tiap kriteria. Sikap bernalar kritis, mandiri, gotong royong, dan kreatif dapat diamati terpisah.','RPP, hlm. 19, Rubrik Penilaian LK 2 dan Penilaian Sikap.');
}
{
 let s=base('Refleksi akhir','PERTEMUAN 2','Jawab singkat secara mandiri');
 steps(s,['Apa yang membuat petunjuk mudah diikuti?','Bagian mana yang kalian perbaiki hari ini?','Keterampilan apa yang masih ingin kalian latih?'],70,215,1120,100);
 band(s,'Simpulan · Teks prosedur membantu pembaca melakukan kegiatan secara runtut.');
 notes(s,'Pertemuan 2, 5 menit. Tutup dengan simpulan bersama dan refleksi individu. Beri apresiasi atas kerja sama. Kumpulkan teks dan LKPD.');
}
{
 let s=base('Sumber dan panduan guru','LAMPIRAN','Slide ini dapat dilewati saat mengajar');
 tx(s,'Panduan Guru Bahasa Indonesia untuk SMP/MTs Kelas VII, Edisi Revisi (2023)',65,210,1120,95,23,C.navy,true);
 tx(s,'Bab 3 “Hal yang Baik bagi Tubuh”, terutama hlm. 110–114.',65,308,1120,52,20,C.muted);
 tx(s,'Rencana Pelaksanaan Pembelajaran Bahasa Indonesia · Teks Prosedur',65,382,1120,70,23,C.navy,true);
 tx(s,'Alur kegiatan, materi, dan rubrik pada hlm. 1–7 dan 11–19. Sumber mencantumkan kelas VII. Presentasi ini diadaptasi untuk kelas VIII.',65,457,1120,100,20,C.muted);
 notes(s,'Lampiran guru. RPP membagi pembelajaran menjadi dua pertemuan masing-masing 80 menit. Buku panduan memuat cakupan lebih luas dengan empat pertemuan. Materi dipilih sesuai RPP dan disesuaikan untuk kelas VIII.','Panduan Guru Bahasa Indonesia untuk SMP/MTs Kelas VII (Edisi Revisi), 2023, Bab 3. RPP Bahasa Indonesia, Teks Prosedur, dokumen yang diberikan pengguna.');
}
await fs.mkdir('.ppt-build/render',{recursive:true});
const ppt=await PresentationFile.exportPptx(p);
await ppt.save('output/Teks_Prosedur_Kelas_VIII.pptx');
console.log('Exported '+p.slides.items.length+' slides');
if(process.env.RENDER==='1'){
 for(let i=0;i<p.slides.items.length;i++){
  try {let b=await p.export({slide:p.slides.items[i],format:'png',scale:0.75});await fs.writeFile('.ppt-build/render/'+String(i+1).padStart(2,'0')+'.png',new Uint8Array(await b.arrayBuffer()));}
  catch(e){console.error('render',i+1,e.message)}
 }
}
