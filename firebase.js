const firebaseConfig = {
    apiKey: "AIzaSyB7zc8pgY_k3pW4bo7pNfDi2lUn5tYRByg",
    authDomain: "penjualan-online-55467.firebaseapp.com",
    projectId: "penjualan-online-55467",
    storageBucket: "penjualan-online-55467.firebasestorage.app",
    messagingSenderId: "873643144155",
    appId: "1:873643144155:web:5caf7e030a67cafe076dfe",
    measurementId: "G-DGGFC48G96"
  };
  
  firebase.initializeApp(firebaseConfig);
  const auth = firebase.auth();
  const db = firebase.firestore();
  
  // ===== AUTH & PROFIL =====
  async function registerUser(data) {
      const userCred = await auth.createUserWithEmailAndPassword(data.email, data.password);
      await db.collection("users").doc(userCred.user.uid).set({
          nama: data.nama, email: data.email, jenisKelamin: data.jenisKelamin,
          alamat: data.alamat, noHp: data.noHp, role: "user", foto: "", createdAt: new Date()
      });
      return userCred;
  }
  function loginAccount(email, password) { return auth.signInWithEmailAndPassword(email, password); }
  function logoutAccount() { return auth.signOut(); }
  function checkLoginState(onLogin, onLogout) { auth.onAuthStateChanged((user) => user ? onLogin(user) : onLogout()); }
  async function getUserProfile(uid) {
      const doc = await db.collection("users").doc(uid).get();
      return doc.exists ? { id: doc.id, ...doc.data() } : null;
  }
  async function updateProfil(uid, data) { return db.collection("users").doc(uid).update(data); }
  function fileToBase64(file) {
      return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
      });
  }
  
  // ===== KERANJANG =====
  async function addToCart(userId, barangId, namaBarang, harga, gambar, jumlah, ukuran) {
      const snap = await db.collection("keranjang").where("userId", "==", userId).where("barangId", "==", barangId).where("ukuran", "==", ukuran).get();
      if (!snap.empty) {
          const docId = snap.docs[0].id;
          const dataLama = snap.docs[0].data();
          await db.collection("keranjang").doc(docId).update({ jumlah: dataLama.jumlah + Number(jumlah) });
      } else {
          await db.collection("keranjang").add({ userId, barangId, namaBarang, harga, gambar, jumlah: Number(jumlah), ukuran, createdAt: new Date() });
      }
  }
  async function getCart(userId) {
      const snap = await db.collection("keranjang").where("userId", "==", userId).get();
      const hasil = []; snap.forEach(d => hasil.push({ id: d.id, ...d.data() }));
      return hasil.sort((a, b) => b.createdAt.toDate() - a.createdAt.toDate());
  }
  async function deleteCart(id) { await db.collection("keranjang").doc(id).delete(); }
  
  // ===== PESANAN (ORDER) & PELACAKAN =====
  function generateOrderId() {
      const date = new Date();
      const strDate = date.getFullYear().toString() + (date.getMonth()+1).toString().padStart(2,'0') + date.getDate().toString().padStart(2,'0');
      const random = Math.random().toString(36).substring(2, 6).toUpperCase();
      return `INV-${strDate}-${random}`;
  }
  
  async function checkoutOrder(userId, dataPesanan) {
      const orderId = generateOrderId();
      
      // Simpan pesanan dengan status awal "Dikemas"
      await db.collection("transaksi").add({
          orderId: orderId,
          userId, userName: dataPesanan.namaPenerima, 
          namaBarang: dataPesanan.namaBarang, jumlah: dataPesanan.jumlah, 
          total: dataPesanan.total, ukuran: dataPesanan.ukuran, 
          metodePembayaran: dataPesanan.metode, alamat: dataPesanan.alamat,
          ongkir: dataPesanan.ongkir, catatan: dataPesanan.catatan || "", 
          gambar: dataPesanan.gambar || "",
          status: "Dikemas", 
          waktuDikemas: new Date(), // Waktu mulai dikemas
          tanggal: new Date()
      });
  
      const barangRef = db.collection("barang").doc(dataPesanan.barangId);
      const barangSnap = await barangRef.get();
      if (barangSnap.exists) {
          const stokLama = barangSnap.data().stok;
          await barangRef.update({ stok: stokLama - dataPesanan.jumlah });
      }
  
      await db.collection("riwayat").add({ tipe: "KELUAR", keterangan: `Pesanan ${orderId}: ${dataPesanan.jumlah} pcs ${dataPesanan.namaBarang}`, tanggal: new Date() });
      return orderId;
  }
  
  async function getOrders(userId) {
      const snap = await db.collection("transaksi").where("userId", "==", userId).get();
      const hasil = []; snap.forEach(d => hasil.push({ id: d.id, ...d.data() }));
      return hasil.sort((a, b) => b.tanggal.toDate() - a.tanggal.toDate());
  }
  
  async function updateStatusPesanan(docId, statusBaru) {
      await db.collection("transaksi").doc(docId).update({ status: statusBaru });
  }
  
  // ===== CHAT =====
  async function kirimPesan(orderId, pengirim, pesan) {
      await db.collection("chat").add({ orderId, pengirim, pesan, tanggal: new Date() });
  }
  async function getPesan(orderId) {
      const snap = await db.collection("chat").where("orderId", "==", orderId).get();
      const hasil = []; snap.forEach(d => hasil.push({ id: d.id, ...d.data() }));
      return hasil.sort((a, b) => a.tanggal.toDate() - b.tanggal.toDate());
  }
  
  // ===== BARANG (ADMIN) =====
  async function addBarang(nama, harga, stok, kategori, deskripsi, gambar) {
      await db.collection("barang").add({ nama, harga: Number(harga), stok: Number(stok), kategori: kategori || "Umum", deskripsi: deskripsi || "", gambar: gambar || "", createdAt: new Date() });
      await db.collection("riwayat").add({ tipe: "MASUK", keterangan: `Barang baru: ${nama} (${stok} pcs)`, tanggal: new Date() });
  }
  async function updateStokBarang(id, stokBaru) { await db.collection("barang").doc(id).update({ stok: Number(stokBaru) }); }
  async function deleteBarang(id, nama) {
      await db.collection("barang").doc(id).delete();
      await db.collection("riwayat").add({ tipe: "HAPUS", keterangan: `Barang ${nama} dihapus`, tanggal: new Date() });
  }
  async function getBarang() {
      const snap = await db.collection("barang").get();
      const hasil = []; snap.forEach(d => hasil.push({ id: d.id, ...d.data() }));
      return hasil.sort((a, b) => b.createdAt.toDate() - a.createdAt.toDate());
  }
  async function getAllTransaksi() {
      const snap = await db.collection("transaksi").get();
      const hasil = []; snap.forEach(d => hasil.push({ id: d.id, ...d.data() }));
      return hasil.sort((a, b) => b.tanggal.toDate() - a.tanggal.toDate());
  }
  async function getRiwayat() {
      const snap = await db.collection("riwayat").get();
      const hasil = []; snap.forEach(d => hasil.push({ id: d.id, ...d.data() }));
      return hasil.sort((a, b) => b.tanggal.toDate() - a.tanggal.toDate()).slice(0, 50);
  }