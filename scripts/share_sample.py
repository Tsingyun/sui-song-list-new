"""Export the same share pages to a standalone preview folder."""
from argparse import ArgumentParser
from pathlib import Path
from sitegen.builder import SITE_URL
from sitegen.datalayer import build_song_payload
from sitegen.sharing import build


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('out',type=Path)
    args = parser.parse_args()
    build(args.out,build_song_payload(),SITE_URL)
