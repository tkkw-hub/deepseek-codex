// Test-only stand-in for codex.exe. Its first run reports a usage limit, the
// second run succeeds, so the workgroup's quota wait and automatic review can
// be exercised without touching the real Codex account.
using System;
using System.IO;
using System.Text;

class Program
{
    static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        try { Console.In.ReadToEnd(); } catch { }

        string counter = Path.Combine(Path.GetTempPath(), "codex-workgroup-fake-counter.txt");
        if (!File.Exists(counter))
        {
            File.WriteAllText(counter, "1");
            Console.WriteLine("{\"type\":\"thread.started\",\"thread_id\":\"01a2-fake-limit\"}");
            Console.WriteLine("{\"type\":\"turn.started\"}");
            string message = "You've hit your usage limit. Try again in 20 seconds.";
            Console.WriteLine("{\"type\":\"error\",\"message\":\"" + message + "\"}");
            Console.WriteLine("{\"type\":\"turn.failed\",\"error\":{\"message\":\"" + message + "\"}}");
            return 1;
        }

        Console.WriteLine("{\"type\":\"thread.started\",\"thread_id\":\"01a2-fake-ok\"}");
        Console.WriteLine("{\"type\":\"turn.started\"}");
        Console.WriteLine("{\"type\":\"item.started\",\"item\":{\"id\":\"item_1\",\"type\":\"command_execution\",\"command\":\"echo fake-codex-ready\",\"status\":\"in_progress\"}}");
        Console.WriteLine("{\"type\":\"item.completed\",\"item\":{\"id\":\"item_1\",\"type\":\"command_execution\",\"command\":\"echo fake-codex-ready\",\"exit_code\":0,\"status\":\"completed\"}}");
        Console.WriteLine("{\"type\":\"item.completed\",\"item\":{\"id\":\"item_2\",\"type\":\"agent_message\",\"text\":\"FAKE_CODEX_OK: fake task completed.\\n可交给 DeepSeek：请核对工作区状态并汇报。\"}}");
        Console.WriteLine("{\"type\":\"turn.completed\"}");
        return 0;
    }
}
