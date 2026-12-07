"""Read each statement in its own short-lived process, with a memory limit and a time limit.

A PDF is a program-like file that anyone can craft. A small one can unpack into gigabytes, or hold text that keeps
the parser busy for minutes. In the server's own process, that would take the server down for everyone. In a
child process, the limit stops it, and only that one upload fails.
"""
import multiprocessing
import resource
import threading
from io import BytesIO

from statements import Unreadable, parse_statement

# "forkserver": one helper process imports pandas and pdfplumber once, then each child starts as a copy of it,
# in milliseconds. (Plain "fork" would copy the server's threads too, which can deadlock.)
_context = multiprocessing.get_context("forkserver")
_context.set_forkserver_preload(["statements"])


class TooBig(Exception):
    """The statement needed more memory or time than its limit."""


def _read(conn, data, password, pages, memory):
    try:
        resource.setrlimit(resource.RLIMIT_AS, (memory, memory))  # MemoryError past this many bytes
    except (ValueError, OSError):
        pass  # macOS doesn't enforce RLIMIT_AS; the time limit still applies there
    try:
        conn.send(("ok", parse_statement(BytesIO(data), password, pages)))
    except Unreadable as error:
        conn.send(("unreadable", str(error)))
    except MemoryError:
        conn.send(("too big", None))
    except Exception as error:  # noqa: BLE001 (only the type goes back: messages can quote the statement)
        # pdfplumber wraps pdfminer's errors, a MemoryError from a zip-bomb PDF included
        conn.send(("too big", None) if any(isinstance(a, MemoryError) for a in error.args) else ("error", type(error).__name__))


def parse(data, password=None, pages=None, *, seconds, memory, slots: threading.BoundedSemaphore):
    """parse_statement(data) in a child process. Raises Unreadable, TooBig, or RuntimeError (with the error type only).

    slots: how many children may run at once (so a burst of uploads can't add up past the server's memory).
    Waits up to `seconds` for a free slot, then up to `seconds` for the child.
    """
    if not slots.acquire(timeout=seconds):
        raise TooBig("busy")
    try:
        receive, send = _context.Pipe(duplex=False)
        child = _context.Process(target=_read, args=(send, data, password, pages, memory), daemon=True)
        child.start()
        send.close()  # now only the child holds it, so a dead child shows up as EOFError below
        try:
            if not receive.poll(seconds):
                raise TooBig("too slow")
            status, value = receive.recv()
        except EOFError:  # the child died without answering, e.g. killed by the system for using too much memory
            raise TooBig("died") from None
        finally:
            child.kill()  # a no-op if it already finished
            child.join()
            receive.close()
    finally:
        slots.release()
    if status == "ok":
        return value
    if status == "unreadable":
        raise Unreadable(value)
    if status == "too big":
        raise TooBig("memory")
    raise RuntimeError(value)
