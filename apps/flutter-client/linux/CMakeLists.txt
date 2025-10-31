# Project-level configuration.
cmake_minimum_required(VERSION 3.10)
project(whatsapp_linux_client)

# The name of the executable created for the application. Change this to change
# the on-disk name of your application.
set(BINARY_NAME "whatsapp_linux_client")

# Declared in the pubspec.yaml file
set(BUNDLE_ID_OPTION "")

# Define build configuration and output directory
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE "Debug")
endif()
if(NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_CONFIGURATION_TYPES "Debug" "Profile" "Release")
endif()

# Compilation settings that should be applied to the entire project.
if(NOT MSVC)
  add_compile_options(-Wall -Wextra -Wno-unused-parameter -Werror=return-type)
endif()

# Flutter-specific variables for Dart packages.
set(FLUTTER_VERSION "0.0.0" CACHE STRING "Flutter SDK version")
set(FLUTTER_VERSION_MAJOR 0)
set(FLUTTER_VERSION_MINOR 0)
set(FLUTTER_VERSION_PATCH 0)
set(FLUTTER_VERSION_BUILD 0)

# Dependency "flutter" should not be publicly exposed to users of this library.
add_subdirectory(flutter)

# Now add the generated flutter_windows, flutter_glfw, flutter_linux plugins
# if they exist.
if(FLUTTER_LINUX)
  add_subdirectory("flutter/ephemeral/.plugin_symlinks/flutter_linux" flutter_linux)
endif()

# The Flutter tooling requires that developers have a version of Visual Studio
# installed that includes CMake 3.14 or later. You should not increase this
# version, as doing so will cause the install step to break for Visual Studio
# users that do not have a recent enough version.
cmake_minimum_required(VERSION 3.14)

# Project-level configuration.
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE "Debug")
endif()

set(PROJECT_NAME "whatsapp_linux_client")
project(${PROJECT_NAME} LANGUAGES CXX)

set(BINARY_NAME "whatsapp_linux_client")

cmake_policy(SET CMP0063 NEW)

set(CMAKE_CXX_VISIBILITY_PRESET hidden)
set(CMAKE_C_VISIBILITY_PRESET hidden)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(PROJECT_SOURCE_DIR "${CMAKE_CURRENT_SOURCE_DIR}")

set(FLUTTER_MANAGED_DIR "${PROJECT_SOURCE_DIR}/flutter")

# List sources in the ./src directory that should be included in the executable
set(SOURCES
  "main.cc"
)

# All source files generated the Flutter tool, as defined by the tooling.
# This is really only used by the Flutter plugin system to know where to
# find the root build files.
set(FLUTTER_TOOL_ENVIRONMENT
  "${FLUTTER_ROOT}/packages/flutter_tools/templates/linux/cmake/linux_flutter_cmaketoolchain.cmake"
)

if(NOT FLUTTER_TARGET_PLATFORM)
  set(FLUTTER_TARGET_PLATFORM "linux-x64")
endif()

set(CMAKE_MODULE_PATH ${CMAKE_MODULE_PATH} "${FLUTTER_MANAGED_DIR}")

include(flutter/CMakeLists.txt)

add_executable(${BINARY_NAME} ${SOURCES})

apply_flutter_cmake_configuration(${BINARY_NAME})

target_link_libraries(${BINARY_NAME} flutter)
target_include_directories(${BINARY_NAME} PRIVATE "${CMAKE_CURRENT_SOURCE_DIR}")
