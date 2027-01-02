/** Returns every sequence of two or more tiles that spells a digraph. Tiles are indices in `characters`. */
export function getDigraphSpellings(digraphs: readonly string[], characters: readonly string[]): number[][] {
  return digraphs.flatMap((digraph) => getSpellings(digraph, characters)).filter((spelling) => spelling.length > 1);
}

function getSpellings(text: string, characters: readonly string[]): number[][] {
  if (text === '') {
    return [[]];
  }

  return characters.flatMap((character, index) => {
    if (character === '' || !text.startsWith(character)) {
      return [];
    }

    return getSpellings(text.slice(character.length), characters).map((spelling) => [index, ...spelling]);
  });
}
