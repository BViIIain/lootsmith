// A pretend Path of Exile 2 for the test, run by Wine: Ctrl+Alt+C copies a made-up item. F9 = copy nothing, F10 = copy 900 ms late.
#include <windows.h>
#include <stdio.h>
#include <wchar.h>
static FILE *out; static int copies, silent, late;
static void put(const char *s) { fprintf(out, "%s\n", s); fflush(out); }
static void copy(HWND h) {
  wchar_t t[300]; copies++;
  wsprintfW(t, copies % 2 ? L"Item Class: Rings\r\nRarity: Rare\r\nTest Ring %d\r\n" : L"\x041A\x043B\x0430\x0441\x0441 \x043F\x0440\x0435\x0434\x043C\x0435\x0442\x0430: \x041A\x043E\x043B\x044C\x0446\x0430\r\n\x0420\x0435\x0434\x043A\x043E\x0441\x0442\x044C: \x0420\x0435\x0434\x043A\x0438\x0439\r\n\x041A\x043E\x043B\x044C\x0446\x043E %d\r\n", copies);
  HGLOBAL g = GlobalAlloc(GMEM_MOVEABLE, (wcslen(t) + 1) * sizeof *t); wcscpy(GlobalLock(g), t); GlobalUnlock(g);
  if (OpenClipboard(h)) { EmptyClipboard(); SetClipboardData(CF_UNICODETEXT, g); CloseClipboard(); fprintf(out, "copied %d\n", copies); fflush(out); } else put("clipboard busy");
}
static LRESULT CALLBACK proc(HWND h, UINT m, WPARAM w, LPARAM l) {
  if (m == WM_KEYDOWN || m == WM_SYSKEYDOWN) {
    int c = GetKeyState(VK_CONTROL) < 0, a = GetKeyState(VK_MENU) < 0;
    fprintf(out, "key %d ctrl %d alt %d now %d %d\n", (int)w, c, a, GetAsyncKeyState(VK_CONTROL) < 0, GetAsyncKeyState(VK_MENU) < 0); fflush(out);
    if (w == VK_F9) { silent = !silent; put(silent ? "silent on" : "silent off"); return 0; }
    if (w == VK_F10) { late = !late; put(late ? "late on" : "late off"); return 0; }
    if (w == 'C' && c && a) { put("asked"); if (!silent) { if (late) SetTimer(h, 1, 900, 0); else copy(h); } return 0; }
  }
  if (m == WM_TIMER) { KillTimer(h, 1); copy(h); return 0; }
  if (m == WM_LBUTTONDOWN) { fprintf(out, "click %d %d\n", (short)LOWORD(l), (short)HIWORD(l)); fflush(out); }
  if (m == WM_SETFOCUS) put("focus"); if (m == WM_KILLFOCUS) put("focus lost");
  if (m == WM_DESTROY) { PostQuitMessage(0); return 0; }
  return DefWindowProcW(h, m, w, l);
}
int WINAPI WinMain(HINSTANCE i, HINSTANCE p, LPSTR cmd, int s) {
  out = fopen(*cmd ? cmd : "fakegame.log", "a");
  WNDCLASSW c = {0}; c.lpfnWndProc = proc; c.hInstance = i; c.lpszClassName = L"POEWindowClass"; c.hbrBackground = CreateSolidBrush(RGB(60, 20, 20)); c.hCursor = LoadCursor(0, IDC_ARROW); RegisterClassW(&c);
  // borderless over the whole screen, like Windowed Fullscreen
  HWND h = CreateWindowExW(0, c.lpszClassName, L"Path of Exile 2", WS_POPUP | WS_VISIBLE, 0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN), 0, 0, i, 0);
  SetForegroundWindow(h); put("ready");
  MSG m; while (GetMessageW(&m, 0, 0, 0) > 0) { TranslateMessage(&m); DispatchMessageW(&m); }
  return 0;
}
