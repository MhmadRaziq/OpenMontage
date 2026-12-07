#import <Foundation/Foundation.h>
#import <PDFKit/PDFKit.h>

static void visit(PDFOutline *node, PDFDocument *document, NSMutableArray *records) {
    PDFDestination *destination = node.destination;
    if (!destination && [node.action isKindOfClass:[PDFActionGoTo class]]) {
        destination = ((PDFActionGoTo *)node.action).destination;
    }
    if (node.label && destination.page) {
        NSUInteger index = [document indexForPage:destination.page];
        if (index < document.pageCount) [records addObject:@{@"title": node.label, @"page": @(index + 1)}];
    }
    for (NSUInteger index = 0; index < node.numberOfChildren; index++) {
        visit([node childAtIndex:index], document, records);
    }
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 2) return 1;
        NSURL *url = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[1]]];
        PDFDocument *document = [[PDFDocument alloc] initWithURL:url];
        if (!document) return 1;
        NSMutableArray *records = [NSMutableArray array];
        if (document.outlineRoot) visit(document.outlineRoot, document, records);
        NSData *json = [NSJSONSerialization dataWithJSONObject:records options:0 error:nil];
        if (!json) return 1;
        [[NSFileHandle fileHandleWithStandardOutput] writeData:json];
        return 0;
    }
}
