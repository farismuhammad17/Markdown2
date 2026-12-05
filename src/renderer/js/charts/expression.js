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

const FUNCTIONS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, exp: Math.exp,
    ln: Math.log, log: Math.log10, log2: Math.log2,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign,
    min: Math.min, max: Math.max, pow: Math.pow
};

const CONSTANTS = { pi: Math.PI, e: Math.E, tau: Math.PI * 2 };

const TOKEN = /\s*(\d*\.?\d+(?:e[+-]?\d+)?|[a-z_][a-z0-9_]*|\*\*|[-+*/^(),π])/iy;

function tokenize(source) {
    const tokens = [];
    TOKEN.lastIndex = 0;

    while (TOKEN.lastIndex < source.length) {
        if (/^\s*$/.test(source.slice(TOKEN.lastIndex))) break;
        const start = TOKEN.lastIndex;
        const match = TOKEN.exec(source);
        if (!match) throw new Error(`unexpected "${source.slice(start).trim()[0]}" in "${source}"`);
        tokens.push(match[1] === '**' ? '^' : match[1] === 'π' ? 'pi' : match[1]);
    }

    return tokens;
}

function compileExpression(source, variable = 'x') {
    const tokens = tokenize(source);
    let pos = 0;

    const peek = () => tokens[pos];
    const take = () => tokens[pos++];
    const expect = token => {
        if (take() !== token) throw new Error(`expected "${token}" in "${source}"`);
    };
    const startsOperand = token => token !== undefined && (/^[\d.a-z_(]/i.test(token));

    function parseExpression() {
        let node = parseTerm();
        while (peek() === '+' || peek() === '-') {
            const op = take();
            const left = node;
            const right = parseTerm();
            node = op === '+' ? x => left(x) + right(x) : x => left(x) - right(x);
        }
        return node;
    }

    function parseTerm() {
        let node = parseUnary();
        for (;;) {
            if (peek() === '*' || peek() === '/') {
                const op = take();
                const left = node;
                const right = parseUnary();
                node = op === '*' ? x => left(x) * right(x) : x => left(x) / right(x);
            } else if (startsOperand(peek())) {
                const left = node;
                const right = parsePower();
                node = x => left(x) * right(x);
            } else {
                return node;
            }
        }
    }

    function parseUnary() {
        if (peek() === '-') {
            take();
            const operand = parseUnary();
            return x => -operand(x);
        }
        if (peek() === '+') take();
        return parsePower();
    }

    function parsePower() {
        const base = parsePrimary();
        if (peek() !== '^') return base;
        take();
        const exponent = parseUnary();
        return x => Math.pow(base(x), exponent(x));
    }

    function parsePrimary() {
        const token = take();
        if (token === undefined) throw new Error(`"${source}" ends too early`);

        if (token === '(') {
            const inner = parseExpression();
            expect(')');
            return inner;
        }

        if (/^[\d.]/.test(token)) {
            const value = Number(token);
            return () => value;
        }

        const name = token.toLowerCase();
        if (name === variable) return x => x;
        if (name in CONSTANTS) {
            const value = CONSTANTS[name];
            return () => value;
        }

        if (name in FUNCTIONS) {
            const fn = FUNCTIONS[name];
            expect('(');
            const args = [parseExpression()];
            while (peek() === ',') {
                take();
                args.push(parseExpression());
            }
            expect(')');
            return x => fn(...args.map(arg => arg(x)));
        }

        throw new Error(`unknown name "${token}" in "${source}"`);
    }

    const compiled = parseExpression();
    if (pos < tokens.length) throw new Error(`unexpected "${tokens[pos]}" in "${source}"`);
    return compiled;
}

module.exports = { compileExpression };
