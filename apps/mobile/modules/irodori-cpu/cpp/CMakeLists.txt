# irodori-cpu の本体（vendor/irodori-cpu/src）と、アプリから呼ぶ C の入口（bridge.cpp）を 1 つのライブラリにする。
# ARM64 だけ（iPhone、iOS シミュレーター、Android の arm64-v8a）。ファイルごとの -march は元の CMakeLists.txt と同じ。
cmake_minimum_required(VERSION 3.20)
project(irodori_bridge LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Release)
endif()

set(IRODORI_DIR ${CMAKE_CURRENT_LIST_DIR}/../vendor/irodori-cpu/src)
file(GLOB IRODORI_CORE ${IRODORI_DIR}/*.cpp ${IRODORI_DIR}/audio/*.cpp)
set(IRODORI_KERNELS ${IRODORI_DIR}/kernels/dispatch.cpp ${IRODORI_DIR}/kernels/plain.cpp ${IRODORI_DIR}/kernels/plain-upsample.cpp)

if(NOT CMAKE_SYSTEM_PROCESSOR MATCHES "aarch64|arm64|ARM64")
    message(FATAL_ERROR "irodori_bridge is built for arm64 only, not ${CMAKE_SYSTEM_PROCESSOR}")
endif()

if(ANDROID)
    add_library(irodori_bridge SHARED ${IRODORI_CORE} ${IRODORI_KERNELS} ${CMAKE_CURRENT_LIST_DIR}/bridge.cpp ${CMAKE_CURRENT_LIST_DIR}/jni.cpp)
    # Google Play の 16 KB ページ
    target_link_options(irodori_bridge PRIVATE -Wl,-z,max-page-size=16384)
    target_link_libraries(irodori_bridge PRIVATE log)
else()
    add_library(irodori_bridge STATIC ${IRODORI_CORE} ${IRODORI_KERNELS} ${CMAKE_CURRENT_LIST_DIR}/bridge.cpp)
endif()

set(NEON_SOURCES
    ${IRODORI_DIR}/kernels/neon.cpp ${IRODORI_DIR}/kernels/neon-attention.cpp ${IRODORI_DIR}/kernels/neon-codec.cpp
    ${IRODORI_DIR}/kernels/neon-pack.cpp ${IRODORI_DIR}/kernels/neon-products.cpp ${IRODORI_DIR}/kernels/neon-spectral.cpp
    ${IRODORI_DIR}/kernels/neon-tiles.cpp ${IRODORI_DIR}/kernels/neon-upsample.cpp ${IRODORI_DIR}/kernels/dotprod.cpp
    ${IRODORI_DIR}/kernels/i8mm.cpp)
target_sources(irodori_bridge PRIVATE ${NEON_SOURCES} ${IRODORI_DIR}/kernels/dotprod-tiles.cpp ${IRODORI_DIR}/kernels/i8mm-tiles.cpp)
set_source_files_properties(${NEON_SOURCES} PROPERTIES COMPILE_OPTIONS "-march=armv8-a;-ffp-contract=off")
set_source_files_properties(${IRODORI_DIR}/kernels/dotprod-tiles.cpp PROPERTIES COMPILE_OPTIONS "-march=armv8.2-a+dotprod;-ffp-contract=off")
set_source_files_properties(${IRODORI_DIR}/kernels/i8mm-tiles.cpp PROPERTIES COMPILE_OPTIONS "-march=armv8.2-a+dotprod+i8mm+bf16;-ffp-contract=off")

include(CheckCXXSourceCompiles)
set(CMAKE_REQUIRED_FLAGS "-march=armv8.2-a+dotprod+i8mm+bf16+sme2")
check_cxx_source_compiles("
    #include <arm_sme.h>
    __arm_new(\"za\") __arm_locally_streaming void f(float * y) {
        svzero_za();
        const svfloat32x2_t v = svld1_f32_x2(svptrue_c32(), y);
        svmopa_za32_f32_m(0, svptrue_b32(), svptrue_b32(), svget2_f32(v, 0), svget2_f32(v, 1));
        svst1_hor_za32(0, 0, svptrue_b32(), y);
    }
    int main() { float y[64] = {}; f(y); }" IRODORI_HAS_SME)
unset(CMAKE_REQUIRED_FLAGS)
if(IRODORI_HAS_SME)
    target_sources(irodori_bridge PRIVATE ${IRODORI_DIR}/kernels/sme.cpp ${IRODORI_DIR}/kernels/sme-tiles.cpp)
    set_source_files_properties(${IRODORI_DIR}/kernels/sme.cpp PROPERTIES COMPILE_OPTIONS "-march=armv8-a;-ffp-contract=off")
    set_source_files_properties(${IRODORI_DIR}/kernels/sme-tiles.cpp PROPERTIES COMPILE_OPTIONS "-march=armv8.2-a+dotprod+i8mm+bf16+sme2;-ffp-contract=off")
    set_source_files_properties(${IRODORI_DIR}/kernels/dispatch.cpp PROPERTIES COMPILE_DEFINITIONS IRODORI_SME)
endif()

# Android の debug ビルドは -O0 になり、読み上げが何倍も遅くなる。開発中も速さを測れるよう、いつも最適化する
target_compile_options(irodori_bridge PRIVATE $<$<CONFIG:Debug>:-O3>)
target_include_directories(irodori_bridge PRIVATE ${IRODORI_DIR} ${CMAKE_CURRENT_LIST_DIR})
find_package(Threads REQUIRED)
target_link_libraries(irodori_bridge PRIVATE Threads::Threads)
