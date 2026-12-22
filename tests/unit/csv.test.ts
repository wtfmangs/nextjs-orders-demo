import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/csv";

describe("toCsv", () => {
  it("writes a header and rows with CRLF line ends", () => {
    expect(toCsv(["a", "b"], [[1, "x"]])).toBe("a,b\r\n1,x\r\n");
  });

  it("quotes commas, quotes and new lines", () => {
    expect(toCsv(["v"], [['say "hi", ok'], ["two\nlines"]])).toBe('v\r\n"say ""hi"", ok"\r\n"two\nlines"\r\n');
  });

  it("blocks spreadsheet formula injection", () => {
    expect(toCsv(["v"], [["=HYPERLINK(1)"], ["@cmd"], ["+1"]])).toBe("v\r\n'=HYPERLINK(1)\r\n'@cmd\r\n'+1\r\n");
  });

  it("keeps negative numbers as numbers", () => {
    expect(toCsv(["v"], [[-5]])).toBe("v\r\n-5\r\n");
  });

  it("writes null and undefined as empty cells", () => {
    expect(toCsv(["a", "b"], [[null, undefined]])).toBe("a,b\r\n,\r\n");
  });
});
