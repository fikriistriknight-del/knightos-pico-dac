// Tes host: parser perintah (cmd_parse.h) — baris terlalu panjang, NAME, dan parser angka ketat. Tanpa hardware.
// Yang diuji: logika murni. serial_ctrl.h (yang memanggilnya) TIDAK dikompilasi di host; itu hanya terbukti lewat build PlatformIO.
#include "check.h"
#include "../src/cmd_parse.h"
#include <string>
#include <vector>

// Menyuapkan teks ke CmdLineBuf; mengumpulkan baris lengkap dan jumlah event TOO_LONG.
struct Feed { std::vector<std::string> lines; int tooLong = 0; };
static Feed feedAll(CmdLineBuf& b, const std::string& in) {
  Feed f;
  for (char c : in) {
    CmdLineEvent e = b.feed(c);
    if (e == CMDL_LINE) { f.lines.push_back(b.buf); b.reset(); }
    else if (e == CMDL_TOO_LONG) f.tooLong++;
  }
  return f;
}
static bool pi(const char* s, long expect) { int32_t v = 0; return cmdParseInt(s, &v) && v == expect; }
static bool pdb(const char* s, int expect) { int16_t v = 0; return cmdParseDb01(s, &v) && v == expect; }
static bool pdbBad(const char* s) { int16_t v = 12345; bool r = cmdParseDb01(s, &v); return !r; }
static bool piBad(const char* s) { int32_t v = 12345; return !cmdParseInt(s, &v); }

int main() {
  // ---------- Poin 11: baris > 255 karakter ----------
  { CmdLineBuf b; Feed f = feedAll(b, "STATUS\n");
    CHECK(f.lines.size() == 1 && f.lines[0] == "STATUS" && f.tooLong == 0, "baris normal diteruskan utuh"); }
  { CmdLineBuf b; Feed f = feedAll(b, "A\r\nB\r\n");
    CHECK(f.lines.size() == 2 && f.lines[0] == "A" && f.lines[1] == "B", "CRLF: dua baris, tanpa baris kosong palsu"); }
  { CmdLineBuf b; std::string l(255, 'X'); Feed f = feedAll(b, l + "\n");
    CHECK(f.lines.size() == 1 && f.lines[0] == l && f.tooLong == 0, "tepat 255 karakter DITERIMA utuh"); }
  { CmdLineBuf b; std::string l(256, 'X'); Feed f = feedAll(b, l + "\n");
    CHECK(f.lines.empty() && f.tooLong == 1, "256 karakter DITOLAK (tidak ada baris yang dieksekusi, 1x ERR)"); }
  { CmdLineBuf b; std::string l = "SAVE 1 " + std::string(400, 'Z'); Feed f = feedAll(b, l + "\n");
    CHECK(f.lines.empty() && f.tooLong == 1, "baris 407 karakter: tidak ada eksekusi sebagian ('SAVE 1 ...' tidak lolos)"); }
  { CmdLineBuf b; Feed f = feedAll(b, std::string(300, 'Q') + "\nSTATUS\n");
    CHECK(f.tooLong == 1 && f.lines.size() == 1 && f.lines[0] == "STATUS", "setelah baris panjang, perintah BERIKUTNYA normal (reset sampai newline)"); }
  { CmdLineBuf b; Feed f = feedAll(b, std::string(300, 'Q') + "\r\nSTATUS\r\n");
    CHECK(f.tooLong == 1 && f.lines.size() == 1 && f.lines[0] == "STATUS", "CRLF setelah baris panjang: tetap pulih"); }
  { CmdLineBuf b; Feed f = feedAll(b, std::string(1000, 'Q'));
    CHECK(f.tooLong == 1 && f.lines.empty(), "ERR hanya SEKALI walau ribuan karakter tanpa newline"); 
    Feed g = feedAll(b, "\nHELP\n");
    CHECK(g.lines.size() == 1 && g.lines[0] == "HELP", "newline akhirnya datang: buffer pulih"); }
  { CmdLineBuf b; Feed f = feedAll(b, "\n\r\n\n"); CHECK(f.lines.empty() && f.tooLong == 0, "baris kosong diabaikan"); }
  { CmdLineBuf b; std::string in; for (int i = 0; i < 3; i++) in += std::string(256, 'A') + "\nOK\n";
    Feed f = feedAll(b, in); CHECK(f.tooLong == 3 && f.lines.size() == 3, "berulang: 3 penolakan, 3 baris normal"); }
  { CmdLineBuf b; for (size_t i = 0; i < 255; i++) b.feed('X'); CHECK(b.len == 255 && !b.overflow, "buffer 255 karakter belum overflow");
    CHECK(b.feed('X') == CMDL_TOO_LONG && b.overflow && b.len == 0, "karakter ke-256 memicu overflow");
    CHECK(b.feed('X') == CMDL_NONE, "sisa karakter dibuang diam-diam"); }

  // ---------- Poin 12: NAME ----------
  int idx = -1; char nm[10];
  CHECK(cmdParseName("NAME 2 jazz", 5, &idx, nm) == CMDNAME_OK && idx == 1 && !strcmp(nm, "JAZZ"), "NAME 2 jazz -> slot 2, JAZZ");
  CHECK(cmdParseName("name 5 Rock Mix", 5, &idx, nm) == CMDNAME_OK && idx == 4 && !strcmp(nm, "ROCK MIX"), "spasi di dalam nama dipertahankan");
  CHECK(cmdParseName("NAME 1 ABCDEFGHIJKL", 5, &idx, nm) == CMDNAME_OK && !strcmp(nm, "ABCDEFGHI"), "nama dipotong 9 karakter (sama seperti lama)");
  CHECK(cmdParseName("NAME 1 A\"B\\C", 5, &idx, nm) == CMDNAME_OK && !strcmp(nm, "A_B_C"), "tanda kutip dan backslash -> '_'");
  CHECK(cmdParseName("NAME 3 \x01\x02" "AB\x7f", 5, &idx, nm) == CMDNAME_OK && !strcmp(nm, "AB"), "karakter kontrol dibuang");
  CHECK(cmdParseName("NAME\t4\tX", 5, &idx, nm) == CMDNAME_OK && idx == 3 && !strcmp(nm, "X"), "pemisah TAB diterima");
  CHECK(cmdParseName("  NAME   2   Z", 5, &idx, nm) == CMDNAME_OK && idx == 1 && !strcmp(nm, "Z"), "spasi berlebih diterima");
  CHECK(cmdParseName("NAME 0 X", 5, &idx, nm) == CMDNAME_ERR_INDEX, "indeks 0 -> ERR indeks");
  CHECK(cmdParseName("NAME 6 X", 5, &idx, nm) == CMDNAME_ERR_INDEX, "indeks 6 -> ERR indeks");
  CHECK(cmdParseName("NAME -1 X", 5, &idx, nm) == CMDNAME_ERR_INDEX, "indeks negatif -> ERR indeks");
  CHECK(cmdParseName("NAME ABC X", 5, &idx, nm) == CMDNAME_ERR_INDEX, "indeks bukan angka -> ERR indeks");
  CHECK(cmdParseName("NAME 2X Y", 5, &idx, nm) == CMDNAME_ERR_INDEX, "indeks '2X' -> ERR indeks (atoi lama menerima 2)");
  CHECK(cmdParseName("NAME 99999999999999 Y", 5, &idx, nm) == CMDNAME_ERR_INDEX, "indeks sangat panjang -> ERR indeks");
  CHECK(cmdParseName("NAME", 5, &idx, nm) == CMDNAME_ERR_INDEX, "NAME tanpa argumen -> ERR");
  CHECK(cmdParseName("NAME 1", 5, &idx, nm) == CMDNAME_ERR_EMPTY, "NAME 1 tanpa nama -> ERR nama kosong");
  CHECK(cmdParseName("NAME 1    ", 5, &idx, nm) == CMDNAME_ERR_EMPTY, "NAME 1 hanya spasi -> ERR nama kosong");
  CHECK(cmdParseName("NAME 1 \x01\x02\x03", 5, &idx, nm) == CMDNAME_ERR_EMPTY, "nama hanya karakter kontrol -> ERR nama kosong");
  CHECK(cmdParseName(nullptr, 5, &idx, nm) == CMDNAME_ERR_INDEX, "null aman");
  CHECK(cmdParseName("NAME 1 ABCDEFGHIJKL", 5, &idx, nm) == CMDNAME_OK && nm[9] == '\0', "out[] selalu berakhir NUL");

  // ---------- Poin 13: parser angka ketat ----------
  CHECK(pi("0", 0) && pi("7", 7) && pi("+7", 7) && pi("-7", -7) && pi("180", 180) && pi("007", 7), "bilangan bulat valid");
  CHECK(piBad("") && piBad("+") && piBad("-") && piBad("abc") && piBad("12abc") && piBad("1 2") && piBad("1.5") && piBad("0x10") && piBad("1e3") && piBad("--1") && piBad(" 1") && piBad("1 "),
        "bilangan bulat: non-angka/format lain ditolak (atoi lama -> 0 atau awalan)");
  { int32_t v = 0; CHECK(cmdParseInt(nullptr, &v) == false, "null ditolak"); }
  CHECK(pi("99999999999999999999", CMD_INT_SAT) && pi("-99999999999999999999", -CMD_INT_SAT), "angka raksasa dijenuhkan (tanpa overflow/UB), lalu di-clamp pemanggil");
  { int idx0 = -1; CHECK(cmdParseIndex("1", 5, &idx0) && idx0 == 0 && cmdParseIndex("5", 5, &idx0) && idx0 == 4, "indeks 1..5 valid");
    CHECK(!cmdParseIndex("0", 5, &idx0) && !cmdParseIndex("6", 5, &idx0) && !cmdParseIndex("x", 5, &idx0) && !cmdParseIndex("", 5, &idx0), "indeks di luar/bukan angka ditolak");
    CHECK(cmdParseIndex("10", 10, &idx0) && idx0 == 9 && !cmdParseIndex("11", 10, &idx0), "band EQ 1..10"); }

  CHECK(pdb("5.5", 55) && pdb("+5.5", 55) && pdb("-12.0", -120) && pdb("-12", -120) && pdb("0", 0) && pdb("3,5", 35) && pdb(".5", 5) && pdb("5.", 50) && pdb("-0.3", -3),
        "dB valid: format lama tetap diterima");
  CHECK(pdb("3.25", 32) && pdb("3.99", 39), "digit pecahan ke-2 dst. dipotong seperti lama");
  CHECK(pdb("99", 300) && pdb("-99", -300) && pdb("99999999999", 300) && pdb("-99999999999", -300), "dB dijepit ±30,0 seperti lama (tanpa overflow)");
  CHECK(pdbBad("") && pdbBad("+") && pdbBad("-") && pdbBad(".") && pdbBad(",") && pdbBad("abc") && pdbBad("5.5dB") && pdbBad("1e3") && pdbBad("1.2.3") && pdbBad("--5") && pdbBad("5 ") && pdbBad("0x5"),
        "dB: sampah/format salah ditolak (parseDb01 lama -> 0 atau awalan)");
  { int16_t v = 0; CHECK(!cmdParseDb01(nullptr, &v), "dB null ditolak"); }

  { bool r = false;
    CHECK(cmdParseRot("180", &r) && r && cmdParseRot("ON", &r) && r && cmdParseRot("1", &r) && r && cmdParseRot("TRUE", &r) && r, "ROT: 180/ON/1/TRUE -> 180 derajat");
    CHECK(cmdParseRot("0", &r) && !r && cmdParseRot("OFF", &r) && !r && cmdParseRot("FALSE", &r) && !r, "ROT: 0/OFF/FALSE -> 0 derajat");
    CHECK(!cmdParseRot("90", &r) && !cmdParseRot("abc", &r) && !cmdParseRot("", &r) && !cmdParseRot("1800", &r) && !cmdParseRot(nullptr, &r), "ROT: nilai lain ditolak (dulu diam-diam jadi 0)"); }

  // ---------- Kompatibilitas: semua token yang dikirim web (index.html) tetap valid ----------
  CHECK(pdb("0.0", 0) && pdb("-3.5", -35) && pdb("12.0", 120) && pdb("-24.0", -240), "format toFixed(1) dari web (PRE/BAL/LIMTH/EQB) valid");
  CHECK(pi("10", 10) && pi("200", 200) && pi("441", 441) && pi("48", 48) && pi("96", 96) && pi("5000", 5000), "angka bulat dari web (CF/NIGHT/FADE/BRI/BOOTMS/CLK) valid");

  REPORT("test_cmd_parse");
}
