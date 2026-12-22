type Cue = "forward" | "back" | "across" | "section" | "open" | "close" | "menu" | "success" | "error" | "complete";
export function soundsEnabled(): boolean;
export function setSoundsEnabled(enabled:boolean):void;
export function playCue(cue:Cue):boolean;
export function noteGesture():void;
declare const sound:{soundsEnabled:typeof soundsEnabled;setSoundsEnabled:typeof setSoundsEnabled;playCue:typeof playCue;noteGesture:typeof noteGesture};
export default sound;
