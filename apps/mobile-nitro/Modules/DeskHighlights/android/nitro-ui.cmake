set(DESKH_LEXER "${CMAKE_CURRENT_LIST_DIR}/../lexer")

add_library(DeskHighlightsLexer STATIC
  "${DESKH_LEXER}/desk_highlights.c"
  "${DESKH_LEXER}/Vendor/highlights/highlights.c"
  "${DESKH_LEXER}/Vendor/wasm2c/wasm-rt-impl.c"
  "${DESKH_LEXER}/Vendor/wasm2c/wasm-rt-mem-impl.c"
)

set_target_properties(DeskHighlightsLexer PROPERTIES
  C_STANDARD 99
  C_EXTENSIONS ON
)

target_include_directories(DeskHighlightsLexer
  PUBLIC "${DESKH_LEXER}/include"
  PRIVATE
    "${DESKH_LEXER}"
    "${DESKH_LEXER}/Vendor"
    "${DESKH_LEXER}/Vendor/highlights"
    "${DESKH_LEXER}/Vendor/wasm2c"
)

# Plain malloc memory with explicit bounds checks: no guard-page signal handlers competing with ART.
target_compile_definitions(DeskHighlightsLexer PRIVATE
  WASM_RT_USE_MMAP=0
  WASM_RT_MEMCHECK_BOUNDS_CHECK=1
  WASM_RT_SKIP_SIGNAL_RECOVERY=1
)

# Generated lexers are several times slower unoptimized, so Debug builds use -O2 too.
target_compile_options(DeskHighlightsLexer PRIVATE -O2)

target_link_libraries(DeskHighlights DeskHighlightsLexer)
