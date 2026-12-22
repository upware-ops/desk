set(DESK_REPO_ROOT "${CMAKE_CURRENT_LIST_DIR}/../../../../..")
set(DESK_GHOSTTY_JNILIBS "${DESK_REPO_ROOT}/apps/mobile/modules/desk-terminal/android/src/main/jniLibs")

add_library(desk-ghostty-vt SHARED IMPORTED)
set_target_properties(
  desk-ghostty-vt
  PROPERTIES IMPORTED_LOCATION "${DESK_GHOSTTY_JNILIBS}/${ANDROID_ABI}/libghostty-vt.so"
)

target_include_directories(
  DeskTerminal
  PRIVATE "${DESK_REPO_ROOT}/native/libghostty-vt/include"
)

target_link_libraries(DeskTerminal desk-ghostty-vt log)

# DeskTerminal is linked into NitroUIRuntime as a STATIC archive without --whole-archive,
# so lld drops DeskTerminalJni.cpp.o because its Java_* JNI exports are only resolved via dlsym.
target_sources(
  NitroUIRuntime
  PRIVATE "${CMAKE_CURRENT_LIST_DIR}/src/main/cpp/DeskTerminalJni.cpp"
)
target_include_directories(
  NitroUIRuntime
  PRIVATE "${DESK_REPO_ROOT}/native/libghostty-vt/include"
)
target_link_libraries(NitroUIRuntime PRIVATE desk-ghostty-vt log)
