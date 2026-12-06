/*
----------------------------------------------------------------------
Copyright 2026 Faris Muhammad

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
----------------------------------------------------------------------
*/

const DEFAULT_DOCUMENT = `---
title:
subtitle:
author:
affiliation:
date:
keywords:
subject:
language: en-US
spellcheck: on

size:
orientation:
width: 210mm
height: 297mm
margin-top: 20mm
margin-right: 20mm
margin-bottom: 20mm
margin-left: 20mm
border-width: 0px
border-color: #000000
border-style: solid
background: #ffffff

font-family: "Computer Modern Serif", serif
font-size: 10pt
line-height: 1.5
text-align: left
color: #111111

header-left:
header-center:
header-right:
header-line: off
first-page-header: on
footer-left:
footer-center:
footer-right:
footer-line: off
first-page-footer: on
first-page-number: 1

number-sections: false
number-figures: true
number-tables: true
number-equations: false
figure-prefix: Figure
table-prefix: Table
equation-prefix: Equation
section-prefix: Section
toc-title: Contents
toc-depth: 3
abstract-title: Abstract

citation-style: apa
bibliography:
references-title: References
nocite: false
---

`;

module.exports = { DEFAULT_DOCUMENT };
