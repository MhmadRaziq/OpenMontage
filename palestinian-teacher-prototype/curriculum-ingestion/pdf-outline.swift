import Foundation
import PDFKit

guard CommandLine.arguments.count == 2,
      let document = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) else {
    exit(1)
}
var result: [[String: Any]] = []
func visit(_ outline: PDFOutline) {
    if let label = outline.label,
       let destination = outline.destination ?? (outline.action as? PDFActionGoTo)?.destination,
       let page = destination.page {
        let index = document.index(for: page)
        if index < document.pageCount { result.append(["title": label, "page": index + 1]) }
    }
    for offset in 0..<outline.numberOfChildren {
        if let child = outline.child(at: offset) { visit(child) }
    }
}
if let outline = document.outlineRoot { visit(outline) }
let data = try JSONSerialization.data(withJSONObject: result)
FileHandle.standardOutput.write(data)
