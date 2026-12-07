# Observed control variants

| Reference locator | Geometry | Text | Treatment and states |
| --- | --- | --- | --- |
| Button named Read Book | 120 × 34 px, 8 × 16 px padding, 9999 px radius | 12 px / 700 / 16 px | 14 px icon, 2 px stroke, primary blue, darker on hover, no shadow |
| Link named Quick Notes | 129 × 34 px, same padding and radius | 12 px / 700 / 16 px | 14 px icon, white surface and thin cool border |
| Button named cbse | 58 × 36 px, 0 × 14 px padding, 8 px radius | 12 px / 900 / 16 px | Selected blue with white text |
| Button named jkbose | 72 × 36 px, same padding and radius | 12 px / 900 / 16 px | White resting surface, tinted hover and blue-tinted border |
| Class / subject selects | 101 / 181 × 36 px, 14 px left and 32 px right padding, 8 px radius | 12 px / 900 / 16 px | White and thin cool border; class height 44 px at mobile |
| Search input | 1174 × 44 px desktop, 324 × 44 px mobile, 12 px radius | 14 px / 700 / 20 px desktop | Translucent white, cool border |
| Collapsed chapter button | 1208 × 66 px desktop, 358 × 62 px mobile | 16 px inherited | 16 px chevron, white, 22 px radius and border |
| Worksheet creation link | 218 × 137 px, 16 px padding/radius | 16 px inherited | 16 px icon, pastel gradient, no resting shadow |
| Button named Read Textbook Chapter | 1148 × 52 px, 14 × 24 px padding, 16 px radius | 16 px / 700 / 24 px | 20 px icon, blue gradient, 0 10px 25px rgba(2,132,199,.25) shadow |

Crops of reading, secondary and creation controls are in the local-only `buttons/` directory. Resting, selected, hover and keyboard-focus states were inspected. No destructive or paid action was invoked. Disabled and loading buttons were unavailable in the selected reference flow. The local implementation supplies distinct focus, pressed and disabled states.
