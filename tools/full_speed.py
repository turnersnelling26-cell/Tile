"""Lets this process and everything it starts use the fast cores of the PC.

Windows keeps low-priority programs without a window on the slow cores of a mixed processor. Autopilot starts check.py that
way, so on this PC eight tests shared four slow cores and took twice as long, while the fast ones stood idle (measured on
2026-12-27: 34 s against 17 s for the same work). The low priority stays: whoever uses the PC still goes first.
"""
import ctypes
import os
import sys
import time
from ctypes import wintypes

POWER_THROTTLING, EXECUTION_SPEED, SET_INFORMATION = 4, 1, 0x0200


class Throttling(ctypes.Structure):
    _fields_ = [("version", wintypes.ULONG), ("control", wintypes.ULONG), ("state", wintypes.ULONG)]


class Entry(ctypes.Structure):
    _fields_ = [("size", wintypes.DWORD), ("usage", wintypes.DWORD), ("pid", wintypes.DWORD), ("heap", ctypes.c_size_t),
                ("module", wintypes.DWORD), ("threads", wintypes.DWORD), ("parent", wintypes.DWORD), ("base", wintypes.LONG),
                ("flags", wintypes.DWORD), ("exe", wintypes.WCHAR * 260)]


def family(pairs, root):
    """The ids of root and of everything started below it, from (id, parent id) pairs."""
    children = {}
    for pid, parent in pairs:
        children.setdefault(parent, []).append(pid)
    found, open_ = {root}, [root]
    while open_:
        for pid in children.get(open_.pop(), []):
            if pid not in found:
                found.add(pid)
                open_.append(pid)
    return found


def keep_at_full_speed(every=1.0):
    """Runs until the program ends. The setting is not handed down to new processes, so it looks for them again and again."""
    if sys.platform != "win32":
        return
    k = ctypes.WinDLL("kernel32")
    k.CreateToolhelp32Snapshot.restype = k.OpenProcess.restype = wintypes.HANDLE
    k.CloseHandle.argtypes = [wintypes.HANDLE]
    k.Process32FirstW.argtypes = k.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(Entry)]
    k.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    done = set()
    while True:
        snapshot, pairs, e = k.CreateToolhelp32Snapshot(2, 0), [], Entry()
        e.size = ctypes.sizeof(Entry)
        more = k.Process32FirstW(snapshot, ctypes.byref(e))
        while more:
            pairs.append((e.pid, e.parent))
            more = k.Process32NextW(snapshot, ctypes.byref(e))
        k.CloseHandle(snapshot)
        ours = family(pairs, os.getpid())
        for pid in ours - done:
            handle = k.OpenProcess(SET_INFORMATION, False, pid)
            if handle:
                full = Throttling(1, EXECUTION_SPEED, 0)
                k.SetProcessInformation(handle, POWER_THROTTLING, ctypes.byref(full), ctypes.sizeof(full))
                k.CloseHandle(handle)
        done = ours  # ended ids are forgotten: Windows gives them out again
        time.sleep(every)
